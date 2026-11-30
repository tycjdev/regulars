-- M10 (part 4): a lead form for your own website.
-- Each workspace can switch on one form. Anyone with its link (or the snippet on the business's own site) can send an
-- enquiry; it arrives as a contact (or joins the existing one with that email), a note on their timeline with the
-- message, and a "reply" task due today. Submissions go through the `lead` edge function, which hashes the sender's
-- IP for rate limits; the database never sees the raw address.

create table public.lead_forms (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  key          text not null unique default replace(gen_random_uuid()::text, '-', ''),
  enabled      boolean not null default true,
  tag          text not null default 'web lead' check (char_length(btrim(tag)) between 1 and 30),
  assignee_id  uuid,
  thanks       text not null default 'Thanks! We got your message and will get back to you soon.' check (char_length(btrim(thanks)) between 1 and 300),
  created_at   timestamptz not null default now(),
  -- the reply task goes to this teammate; if they leave, it goes to nobody in particular
  foreign key (workspace_id, assignee_id) references public.members (workspace_id, user_id) on delete set null (assignee_id)
);

alter table public.lead_forms enable row level security;
create policy "admins see the lead form" on public.lead_forms
  for select to authenticated using (public.has_role(workspace_id, '{owner,admin}'));
create policy "admins create the lead form" on public.lead_forms
  for insert to authenticated with check (public.has_role(workspace_id, '{owner,admin}'));
create policy "admins change the lead form" on public.lead_forms
  for update to authenticated using (public.has_role(workspace_id, '{owner,admin}')) with check (public.has_role(workspace_id, '{owner,admin}'));
revoke all on public.lead_forms from anon;
grant select on public.lead_forms to authenticated;
grant insert (workspace_id, assignee_id) on public.lead_forms to authenticated;
grant update (enabled, tag, assignee_id, thanks) on public.lead_forms to authenticated;

-- A new link, for when the old one is being abused. The old link stops working at once.
create function public.new_lead_key(ws uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare k text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.has_role(ws, '{owner,admin}') then
    raise exception 'Only owners and admins can change the lead form.' using errcode = '42501';
  end if;
  update public.lead_forms set key = k where workspace_id = ws;
  return k;
end;
$$;
revoke execute on function public.new_lead_key(uuid) from public, anon;
grant execute on function public.new_lead_key(uuid) to authenticated;

-- What the public form page needs to know: the business's name and whether the form is open. Nothing else.
create function public.lead_form_info(form_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business', w.name, 'open', f.enabled)
  from public.lead_forms f join public.workspaces w on w.id = f.workspace_id
  where f.key = form_key;
$$;
revoke execute on function public.lead_form_info(text) from public;
grant execute on function public.lead_form_info(text) to anon, authenticated;

-- ---------------------------------------------------------------- receiving an enquiry
create table public.lead_log (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ip_hash      text not null,
  at           timestamptz not null default now()
);
create index lead_log_ip_idx on public.lead_log (ip_hash, at);
create index lead_log_ws_idx on public.lead_log (workspace_id, at);
alter table public.lead_log enable row level security;   -- no policies: only the database's own functions use it
revoke all on public.lead_log from anon, authenticated;

create function public.submit_lead(form_key text, name text, email text, phone text, message text, ip_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f    public.lead_forms;
  tz   text;
  nm   text := btrim(coalesce(name, ''));
  em   text := nullif(lower(btrim(coalesce(email, ''))), '');
  ph   text := nullif(btrim(coalesce(phone, '')), '');
  msg  text := nullif(btrim(coalesce(message, '')), '');
  cid  uuid;
  existing boolean := false;
begin
  select * into f from public.lead_forms lf where lf.key = form_key;
  if f.workspace_id is null or not f.enabled then
    raise exception 'This form isn’t taking enquiries right now.' using errcode = 'P0002';
  end if;
  if char_length(nm) not between 1 and 120 then
    raise exception 'Please add your name.' using errcode = '22023';
  end if;
  if em is null and ph is null then
    raise exception 'Please add an email or a phone number, so they can reply.' using errcode = '22023';
  end if;
  if em is not null and (char_length(em) > 200 or position('@' in em) < 2) then
    raise exception 'That email doesn’t look right.' using errcode = '22023';
  end if;
  if char_length(coalesce(ph, '')) > 40 or char_length(coalesce(msg, '')) > 2000 then
    raise exception 'That’s a bit long. Please shorten it.' using errcode = '22023';
  end if;

  -- 5 enquiries an hour from one sender, 200 a day per business. Old entries are cleared as we go.
  delete from public.lead_log l where l.at < now() - interval '2 days';
  if (select count(*) from public.lead_log l where l.ip_hash = submit_lead.ip_hash and l.at > now() - interval '1 hour') >= 5
     or (select count(*) from public.lead_log l where l.workspace_id = f.workspace_id and l.at > now() - interval '1 day') >= 200 then
    raise exception 'Too many messages for now. Please try again later.' using errcode = '54000';
  end if;
  insert into public.lead_log (workspace_id, ip_hash) values (f.workspace_id, submit_lead.ip_hash);

  -- Someone already in the list (same email) gets the enquiry on their own timeline instead of a duplicate.
  if em is not null then
    select c.id into cid from public.contacts c where c.workspace_id = f.workspace_id and lower(c.email) = em order by c.created_at limit 1;
  end if;
  if cid is not null then
    existing := true;
    update public.contacts c set
      phone = coalesce(c.phone, ph),
      tags  = case when f.tag = any (c.tags) or cardinality(c.tags) >= 20 then c.tags else c.tags || f.tag end
    where c.id = cid;
  else
    insert into public.contacts (workspace_id, name, email, phone, tags)
    values (f.workspace_id, nm, em, ph, array[f.tag]) returning id into cid;
  end if;

  insert into public.activities (workspace_id, contact_id, kind, body)
  values (f.workspace_id, cid, 'note', left('Enquiry from your website form' || coalesce(E':\n\n' || msg, '.')
          || case when existing and nm <> '' then E'\n\n(Sent as “' || nm || '”.)' else '' end, 5000));

  select w.timezone into tz from public.workspaces w where w.id = f.workspace_id;
  insert into public.tasks (workspace_id, title, due_on, assignee_id, contact_id)
  values (f.workspace_id, left('Reply to ' || nm || '’s enquiry', 200), (now() at time zone tz)::date, f.assignee_id, cid);

  return jsonb_build_object('thanks', f.thanks);
end;
$$;
-- Only the edge function (with the project's secret key) may call this.
revoke execute on function public.submit_lead(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_lead(text, text, text, text, text, text) to service_role;
