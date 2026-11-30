-- X2b (plan 2026-11-30-x2-invite-open-count, Owner approved 30/11): count how often an invite link is opened, anonymously.
-- One row per first opening on a device: local date, topic, entry kind (s1 share card / s4 "Rủ bạn tập cùng") and the
-- link's random 8-character code. No IP, no user agent, no user id. The only writer is the public Edge function
-- `invite-open` (verify_jwt = false, the Owner's exception of 30/11), which calls the RPC below with the service role.
-- Light limits against inflated counts: one row per code per 10 minutes, at most 2,000 rows per day in total.

create table private.invite_opens (
  id bigint generated always as identity primary key,
  opened_on date not null default ((pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date),
  topic text not null check (topic in ('co-vai', 'lung', 'hong-chan', 'toan-than')),
  kind text not null check (kind in ('s1', 's4')),
  code text not null check (code ~ '^[a-z0-9]{8}$'),
  created_at timestamptz not null default pg_catalog.now()
);
create index invite_opens_code_created_idx on private.invite_opens (code, created_at desc);
create index invite_opens_opened_on_idx on private.invite_opens (opened_on);

alter table private.invite_opens enable row level security;
revoke all on table private.invite_opens from public, anon, authenticated, service_role;
revoke all on sequence private.invite_opens_id_seq from public, anon, authenticated, service_role;
comment on table private.invite_opens is 'Anonymous invite-link openings (topic, kind, random link code, date). No IP, user agent or user id.';

create or replace function public.mcy_record_invite_open(p_topic text, p_kind text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if p_topic is null or p_topic not in ('co-vai', 'lung', 'hong-chan', 'toan-than')
    or p_kind is null or p_kind not in ('s1', 's4')
    or p_code is null or p_code !~ '^[a-z0-9]{8}$' then
    raise exception using errcode = '22023', message = 'invalid_invite_open';
  end if;

  -- One writer at a time, so the daily cap and the per-code window hold under concurrent calls.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.invite-opens', 0));

  if exists (
    select 1 from private.invite_opens o
    where o.code = p_code and o.created_at > pg_catalog.now() - interval '10 minutes'
  ) then
    return pg_catalog.jsonb_build_object('recorded', false, 'reason', 'recent');
  end if;

  if (select pg_catalog.count(*) from private.invite_opens o where o.opened_on = v_today) >= 2000 then
    return pg_catalog.jsonb_build_object('recorded', false, 'reason', 'daily_cap');
  end if;

  insert into private.invite_opens (opened_on, topic, kind, code) values (v_today, p_topic, p_kind, p_code);
  return pg_catalog.jsonb_build_object('recorded', true);
end;
$function$;

comment on function public.mcy_record_invite_open(text, text, text)
  is 'Records one anonymous invite-link opening. Service role only (Edge invite-open). One row per code per 10 minutes, 2,000 rows per day.';
revoke all on function public.mcy_record_invite_open(text, text, text) from public, anon, authenticated;
grant execute on function public.mcy_record_invite_open(text, text, text) to service_role;
