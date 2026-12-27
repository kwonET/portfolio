-- Visit log. Written only by the "visit" Edge Function (service_role).

create table public.visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  ip inet not null,
  country text check (char_length(country) <= 300),
  city text check (char_length(city) <= 300),
  timezone text check (char_length(timezone) <= 300),
  path text check (char_length(path) <= 300),
  referrer text check (char_length(referrer) <= 300),
  user_agent text check (char_length(user_agent) <= 300)
);

create index visits_created_at_idx on public.visits (created_at);
create index visits_ip_created_at_idx on public.visits (ip, created_at);

-- RLS on with no policies: the public keys can neither read nor write.
alter table public.visits enable row level security;
revoke all on table public.visits from public, anon, authenticated;
grant select, insert, update on table public.visits to service_role;

-- Counts and inserts in one step, so parallel requests cannot pass the limit.
-- Returns the new id, or null when the IP already has 30 visits in the last minute.
create function public.record_visit(
  p_ip inet,
  p_timezone text,
  p_path text,
  p_referrer text,
  p_user_agent text
) returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(host(p_ip), 0));

  if (
    select count(*) from public.visits
    where ip = p_ip and created_at > now() - interval '1 minute'
  ) >= 30 then
    return null;
  end if;

  insert into public.visits (ip, timezone, path, referrer, user_agent)
  values (p_ip, p_timezone, p_path, p_referrer, p_user_agent)
  returning id into new_id;

  return new_id;
end;
$$;

revoke all on function public.record_visit(inet, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_visit(inet, text, text, text, text)
  to service_role;

-- Delete rows older than 30 days, every day at 18:00 UTC (03:00 in Korea).
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'delete-old-visits',
  '0 18 * * *',
  $$delete from public.visits where created_at < now() - interval '30 days'$$
);
