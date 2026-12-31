create table private.week_attempt(
 wk date, uid uuid references public.profiles on delete cascade,
 started timestamptz not null default now(), finished timestamptz,
 won boolean not null default false, listed boolean not null default false,
 primary key(wk,uid));
create index week_leaders on private.week_attempt(wk,finished) where won and listed;
create table private.week_pair(
 a uuid references public.profiles on delete cascade,b uuid references public.profiles on delete cascade,
 room uuid unique references public.competition_rooms on delete cascade,primary key(a,b));
revoke all on private.week_attempt,private.week_pair from public,authenticated,anon;

create or replace function private.rafeeq_chat_continues(rid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.competition_players me join public.competition_players peer
 on peer.room_id=me.room_id and peer.user_id<>me.user_id
 where me.room_id=rid and me.user_id=auth.uid())
 and (exists(select 1 from public.competition_messages where room_id=rid)
 or exists(select 1 from private.week_pair where room=rid))
$$;

create function public.rafeeq_week(action text default 'view', answer int default null, peer uuid default null, publish boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); w date:=date_trunc('week',now() at time zone 'UTC')::date;
 k int:=(w-date '2020-01-06')/7; n int:=12+k%11; m int:=3+(k/11)%5;
 z int:=k%m; solution int; rid uuid; row1 private.week_attempt; remaining int; winners jsonb;
begin
 if u is null then raise exception 'authentication required'; end if;
 -- Count nonadjacent triples with a specified sum residue.
 if action='start' then
 insert into private.week_attempt(wk,uid) values(w,u) on conflict do nothing;
 elsif action='submit' and answer is not null then
 select count(*) into solution from generate_series(1,n) x
 cross join lateral generate_series(x+2,n) y cross join lateral generate_series(y+2,n) b
 where (x+y+b)%m=z;
 update private.week_attempt set finished=now(),won=answer=solution,listed=publish and answer=solution
 where wk=w and uid=u and finished is null and started>now()-interval '5 minutes';
 elsif action='hide' then
 update private.week_attempt set listed=false where uid=u;
 elsif action='chat' then
 if peer is null or peer=u or not exists(select from private.week_attempt where uid=peer and wk=w and listed and won)
 then raise exception 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended(least(u,peer)::text||greatest(u,peer)::text,1));
 if not private.rafeeq_has_chat_peer(u,peer) then
 insert into public.competition_rooms(creator_id,status,match_scope,max_questions,finished_at)
 values(u,'cancelled','all',5,now()) returning id into rid;
 insert into public.competition_players(room_id,user_id) values(rid,u),(rid,peer);
 insert into private.week_pair values(least(u,peer),greatest(u,peer),rid);
 end if;
 end if;
 select * into row1 from private.week_attempt where uid=u and wk=w;
 remaining:=greatest(0,ceil(extract(epoch from least(row1.started+interval '5 minutes',(w+7)::timestamp at time zone 'UTC')-now()))::int);
 select jsonb_agg(jsonb_build_object('id',uid,'name',display_name,'week',wk) order by wk desc,finished,uid) into winners
 from private.week_attempt join public.profiles on uid=id where wk>=w-28 and won and listed;
 return jsonb_build_object('week',w,'leaders',coalesce(winners,'[]'),'points',(select count(*)*100 from private.week_attempt where uid=u and won),
 'listed',row1.listed,'state',case when row1.started is null then 'new' when row1.won then 'won' when row1.finished is not null then 'lost' when remaining=0 then 'expired' else 'active' end,
 'seconds',remaining,'numbers',case when row1.started is not null then jsonb_build_array(n,m,z) end);
end $$;
revoke all on function public.rafeeq_week(text,int,uuid,boolean) from public,anon;
grant execute on function public.rafeeq_week(text,int,uuid,boolean) to authenticated;
