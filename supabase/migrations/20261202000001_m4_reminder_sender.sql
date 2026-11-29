-- M4: the morning reminder email. A few minutes past every hour, the database looks for people whose
-- workspace clock just reached 8 am (reminders_due), emails each one their due and overdue tasks through
-- Resend, and logs it so nobody gets the same email twice.
-- The Resend API key is never in this file or the code: it lives in Supabase Vault as 'resend_api_key'.

-- Task titles and names are typed by users, so they're escaped before going into an email.
create function public.html_escape(t text)
returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;');
$$;

create function public.reminder_email_html(workspace_name text, tasks jsonb)
returns text language sql immutable set search_path = '' as $$
  select '<div style="background:#f6f8fc;padding:32px 16px;font-family:Poppins,''Segoe UI'',Roboto,Arial,sans-serif;color:#111827">'
    || '<div style="max-width:520px;margin:0 auto">'
    || '<div style="background:#111827;border-radius:20px 20px 0 0;padding:26px 30px">'
    || '<img src="https://crm.tycj.dev/brand/regulars-icon-96.png" width="34" height="34" alt="Regulars" style="vertical-align:middle;border-radius:8px">'
    || '<span style="vertical-align:middle;margin-left:10px;font-size:18px;font-weight:700;color:#fff">Regulars</span>'
    || '<p style="margin:18px 0 0;font-family:Consolas,monospace;font-size:12px;font-weight:600;letter-spacing:.14em;color:#f2b544">&gt;_ GOOD MORNING</p></div>'
    || '<div style="background:#fff;border:2px solid #e5e7eb;border-top:0;border-radius:0 0 20px 20px;padding:30px">'
    || '<h1 style="margin:0;font-size:24px;font-weight:800">Today at <span style="color:#2f5bea">' || public.html_escape(workspace_name) || '</span></h1>'
    || '<div style="width:72px;height:6px;border-radius:3px;background:#2f5bea;margin:14px 0 20px;font-size:0">&nbsp;</div>'
    || (select string_agg(
          '<div style="padding:12px 0;border-top:2px solid #e5e7eb">'
          || '<div style="font-size:16px;font-weight:600">' || public.html_escape(t->>'title') || '</div>'
          || '<div style="margin-top:4px;font-size:13px;color:' || case when (t->>'overdue')::boolean then '#b91c1c' else '#6b7280' end || '">'
          || case when (t->>'overdue')::boolean then 'Overdue since ' || to_char((t->>'due_on')::date, 'Mon FMDD') else 'Due today' end
          || coalesce(' · ' || public.html_escape(t->>'contact'), '') || '</div></div>', '')
        from jsonb_array_elements(tasks) t)
    || '<p style="margin:24px 0 0"><a href="https://crm.tycj.dev/app" style="display:inline-block;background:#2f5bea;color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:12px">Open my tasks &rarr;</a></p>'
    || '<p style="margin:24px 0 0;padding-top:18px;border-top:2px solid #e5e7eb;font-size:12px;color:#6b7280">You get this because you have tasks due. Turn it off any time in Settings.</p>'
    || '</div></div></div>';
$$;

create function public.send_morning_reminders()
returns int language plpgsql security definer set search_path = '' as $$
declare
  r   record;
  key text;
  n   int := 0;
  cnt int;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if key is null then
    raise warning 'Morning reminders skipped: add resend_api_key to Supabase Vault.';
    return 0;
  end if;
  for r in select * from public.reminders_due(now()) loop
    cnt := jsonb_array_length(r.tasks);
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', 'Regulars <reminders@mail.tycj.dev>',
        'to', jsonb_build_array(r.email),
        'subject', cnt || case when cnt = 1 then ' task' else ' tasks' end || ' for today · ' || r.workspace_name,
        'html', public.reminder_email_html(r.workspace_name, r.tasks)));
    insert into public.reminder_log (workspace_id, user_id, local_date, task_count) values (r.workspace_id, r.user_id, r.local_date, cnt);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function public.html_escape(text), public.reminder_email_html(text, jsonb), public.send_morning_reminders() from public, anon, authenticated;

-- Schedule it, but only on the real Supabase database (the test database has no cron or web requests).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;
    perform cron.schedule('regulars-morning-reminders', '5 * * * *', 'select public.send_morning_reminders()');
  end if;
end;
$$;
