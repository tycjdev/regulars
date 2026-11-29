-- M5: search everything, and import a spreadsheet of contacts.
-- Both run with the caller's own rights (security invoker), so row level security still decides what each
-- person can see and write. Search can never return another business's rows; import can never write into one.

-- ---------------------------------------------------------------- search
create function public.search_workspace(ws uuid, q text)
returns table (kind text, id uuid, title text, subtitle text)
language sql stable security invoker set search_path = '' as $$
  with term as (select '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%' as p
                where char_length(btrim(q)) between 1 and 100)
  (select 'contact', c.id, c.name, coalesce(c.email, c.title, '')
     from public.contacts c, term
    where c.workspace_id = ws
      and (c.name ilike term.p or c.email ilike term.p or c.phone ilike term.p or c.title ilike term.p
           or array_to_string(c.tags, ' ') ilike term.p)
    order by c.name limit 8)
  union all
  (select 'company', o.id, o.name, coalesce(o.website, '')
     from public.organizations o, term
    where o.workspace_id = ws and (o.name ilike term.p or o.website ilike term.p)
    order by o.name limit 5)
  union all
  (select 'deal', d.id, d.title, coalesce(d.value::text, '')
     from public.deals d, term
    where d.workspace_id = ws and d.title ilike term.p
    order by d.updated_at desc limit 5)
  union all
  (select 'task', t.id, t.title, coalesce(t.due_on::text, '')
     from public.tasks t, term
    where t.workspace_id = ws and t.done_at is null and t.title ilike term.p
    order by t.due_on nulls last limit 5);
$$;
revoke execute on function public.search_workspace(uuid, text) from public, anon;
grant execute on function public.search_workspace(uuid, text) to authenticated;

-- ---------------------------------------------------------------- import
-- Import contacts from a spreadsheet in one go: all rows or none.
-- Each row: {name, email, phone, title, company, tags: [], notes, custom: {}}.
-- Companies are matched by name (any capitalization) and created if missing. A row whose email is already in
-- the workspace, or appears earlier in the same file, is skipped rather than duplicated.
create function public.import_contacts(ws uuid, rows jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r jsonb;
  org_id uuid;
  em text;
  seen text[] := '{}';
  created int := 0;
  skipped int := 0;
  orgs_created int := 0;
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if not public.has_role(ws, '{owner,admin,member}') then
    raise exception 'Only owners, admins and members can import.' using errcode = '42501';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'Send between 1 and 5000 rows at a time.' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(rows) loop
    em := nullif(lower(btrim(r->>'email')), '');
    if em is not null and (em = any (seen) or exists (
        select 1 from public.contacts c where c.workspace_id = ws and lower(c.email) = em)) then
      skipped := skipped + 1;
      continue;
    end if;
    if em is not null then seen := seen || em; end if;

    org_id := null;
    if nullif(btrim(r->>'company'), '') is not null then
      select o.id into org_id from public.organizations o
       where o.workspace_id = ws and lower(o.name) = lower(btrim(r->>'company')) limit 1;
      if org_id is null then
        insert into public.organizations (workspace_id, name, created_by)
          values (ws, btrim(r->>'company'), uid) returning id into org_id;
        orgs_created := orgs_created + 1;
      end if;
    end if;

    insert into public.contacts (workspace_id, name, email, phone, title, organization_id, notes, tags, custom, created_by)
    values (ws, btrim(r->>'name'), em, nullif(btrim(r->>'phone'), ''), nullif(btrim(r->>'title'), ''), org_id,
            nullif(btrim(r->>'notes'), ''),
            coalesce((select array_agg(distinct lower(btrim(t))) from jsonb_array_elements_text(coalesce(r->'tags', '[]'::jsonb)) t
                      where btrim(t) <> ''), '{}'),
            coalesce(r->'custom', '{}'::jsonb), uid);
    created := created + 1;
  end loop;

  return jsonb_build_object('created', created, 'skipped', skipped, 'companies_created', orgs_created);
end;
$$;
revoke execute on function public.import_contacts(uuid, jsonb) from public, anon;
grant execute on function public.import_contacts(uuid, jsonb) to authenticated;

create index if not exists contacts_workspace_email_idx on public.contacts (workspace_id, lower(email));
create index if not exists organizations_workspace_lname_idx on public.organizations (workspace_id, lower(name));
