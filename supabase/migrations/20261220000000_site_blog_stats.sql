-- tycj.dev blog: view counts and "Was this helpful?" votes. Not part of the CRM: it lives in its own
-- schema (site), with no direct table access for anyone. The blog calls three small functions instead.
-- Nothing personal is stored: a vote only keeps a random id that the reader's browser made up.

create schema if not exists site;
revoke all on schema site from public;

create table site.post_stats (
  slug        text primary key check (slug ~ '^[a-z0-9-]{1,80}$'),
  views       bigint not null default 0,
  helpful     integer not null default 0,
  not_helpful integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table site.votes (
  slug    text not null references site.post_stats (slug) on delete cascade,
  voter   uuid not null,
  helpful boolean not null,
  at      timestamptz not null default now(),
  primary key (slug, voter)
);

alter table site.post_stats enable row level security;
alter table site.votes enable row level security;
revoke all on all tables in schema site from public;

-- One view. The blog counts each reader once a day per post (it remembers in the browser).
create or replace function public.site_view(p_slug text)
returns table (views bigint, helpful integer, not_helpful integer)
language sql security definer set search_path = site, pg_temp as $$
  insert into site.post_stats as s (slug, views) values (p_slug, 1)
  on conflict (slug) do update set views = s.views + 1, updated_at = now()
  returning s.views, s.helpful, s.not_helpful;
$$;

-- One vote per reader per post; voting again changes the vote instead of adding one.
create or replace function public.site_vote(p_slug text, p_voter uuid, p_helpful boolean)
returns table (views bigint, helpful integer, not_helpful integer)
language plpgsql security definer set search_path = site, pg_temp as $$
begin
  insert into site.post_stats (slug) values (p_slug) on conflict (slug) do nothing;
  insert into site.votes (slug, voter, helpful) values (p_slug, p_voter, p_helpful)
  on conflict (slug, voter) do update set helpful = excluded.helpful, at = now();
  update site.post_stats s set
    helpful     = (select count(*) from site.votes v where v.slug = p_slug and v.helpful),
    not_helpful = (select count(*) from site.votes v where v.slug = p_slug and not v.helpful),
    updated_at  = now()
  where s.slug = p_slug;
  return query select s.views, s.helpful, s.not_helpful from site.post_stats s where s.slug = p_slug;
end $$;

-- Counts for the blog list (several posts at once). Read only.
create or replace function public.site_stats(p_slugs text[])
returns table (slug text, views bigint, helpful integer, not_helpful integer)
language sql stable security definer set search_path = site, pg_temp as $$
  select s.slug, s.views, s.helpful, s.not_helpful from site.post_stats s where s.slug = any (p_slugs[1:100]);
$$;

revoke all on function public.site_view(text), public.site_vote(text, uuid, boolean), public.site_stats(text[]) from public;
grant execute on function public.site_view(text), public.site_vote(text, uuid, boolean), public.site_stats(text[]) to anon, authenticated;
