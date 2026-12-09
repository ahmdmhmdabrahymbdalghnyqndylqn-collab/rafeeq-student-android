-- Additive analytics, no student content or historical records changed.
create table if not exists private.rafeeq_daily_usage(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 event text not null check(event in ('home','teacher','competition','library','planner','teacher_request','teacher_error')),
 visits integer not null default 1 check(visits>0),
 last_seen timestamptz not null default now(),
 primary key(user_id,day,event)
);
alter table private.rafeeq_daily_usage enable row level security;
revoke all on private.rafeeq_daily_usage from public,anon,authenticated;
create index if not exists rafeeq_daily_usage_day_event_idx on private.rafeeq_daily_usage(day,event);
create or replace function public.rafeeq_track_usage(event_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or event_name is null or event_name not in ('home','teacher','competition','library','planner','teacher_request','teacher_error') then
  raise exception 'Invalid usage event' using errcode='42501';
 end if;
 insert into private.rafeeq_daily_usage(user_id,day,event)
 values(auth.uid(),(now() at time zone 'UTC')::date,event_name)
 on conflict(user_id,day,event) do update set visits=private.rafeeq_daily_usage.visits+1,last_seen=now()
 where private.rafeeq_daily_usage.last_seen < now()-interval '10 seconds';
end $$;
revoke all on function public.rafeeq_track_usage(text) from public,anon;
grant execute on function public.rafeeq_track_usage(text) to authenticated;
create or replace function public.rafeeq_admin_usage() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare d date := (now() at time zone 'UTC')::date;
begin
 if not (select public.is_admin()) then raise exception 'Administrator required' using errcode='42501';end if;
 return jsonb_build_object(
  'online_users',(select count(*) from public.rafeeq_presence where last_seen>now()-interval '75 seconds'),
  'active_today',(select count(distinct user_id) from private.rafeeq_daily_usage where day=d),
  'teacher_today',(select count(distinct user_id) from private.rafeeq_daily_usage where day=d and event='teacher_request'),
  'teacher_errors_today',(select coalesce(sum(visits),0) from private.rafeeq_daily_usage where day=d and event='teacher_error'),
  'competition_players_now',(select count(distinct p.user_id) from public.competition_players p join public.competition_rooms r on r.id=p.room_id where r.status='active'),
  'competition_players_today',(select count(distinct user_id) from public.competition_players where joined_at>=d::timestamp at time zone 'UTC'),
  'page_visits_today',(select coalesce(sum(visits),0) from private.rafeeq_daily_usage where day=d and event in ('home','teacher','competition','library','planner')),
  'page_breakdown',(select coalesce(jsonb_object_agg(event,visits),'{}'::jsonb) from (select event,sum(visits) visits from private.rafeeq_daily_usage where day=d and event in ('home','teacher','competition','library','planner') group by event) x)
 );
end $$;
revoke all on function public.rafeeq_admin_usage() from public,anon;
grant execute on function public.rafeeq_admin_usage() to authenticated;
