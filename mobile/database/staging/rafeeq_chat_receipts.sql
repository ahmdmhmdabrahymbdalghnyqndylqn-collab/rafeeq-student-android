-- Chat read receipts and short-lived typing signals; no message contents stored.
create table if not exists private.rafeeq_chat_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  peer_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz,
  read_id uuid,
  typing_until timestamptz,
  primary key(user_id,peer_id),
  check(user_id<>peer_id)
);
alter table private.rafeeq_chat_state enable row level security;
revoke all on private.rafeeq_chat_state from public,anon,authenticated;

create or replace function private.rafeeq_has_chat_peer(me uuid,peer uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select me is not null and peer is not null and me<>peer and exists(
   select 1 from public.competition_players a
   join public.competition_players b on b.room_id=a.room_id and b.user_id=peer
   join public.competition_rooms r on r.id=a.room_id and r.status in ('active','finished')
   where a.user_id=me)
$$;
revoke all on function private.rafeeq_has_chat_peer(uuid,uuid) from public,anon,authenticated;

create or replace function public.rafeeq_chat_signal(requested_peer uuid,read_message uuid default null,is_typing boolean default null)
returns table(peer_read_at timestamptz,peer_read_id uuid,peer_typing boolean)
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); mark_time timestamptz; mark_id uuid;
begin
 if not private.rafeeq_has_chat_peer(me,requested_peer) then
   raise exception 'Chat access denied' using errcode='42501';
 end if;
 if read_message is not null then
   select m.created_at,m.id into mark_time,mark_id
   from public.competition_messages m
   join public.competition_rooms r on r.id=m.room_id and r.status in ('active','finished')
   join public.competition_players a on a.room_id=m.room_id and a.user_id=me
   join public.competition_players b on b.room_id=m.room_id and b.user_id=requested_peer
   where m.id=read_message and m.sender_id=requested_peer;
   if mark_id is null then raise exception 'Invalid read receipt' using errcode='42501';end if;
   insert into private.rafeeq_chat_state as s(user_id,peer_id,read_at,read_id)
   values(me,requested_peer,mark_time,mark_id)
   on conflict(user_id,peer_id) do update set read_at=excluded.read_at,read_id=excluded.read_id
   where s.read_at is null or (s.read_at,s.read_id)<(excluded.read_at,excluded.read_id);
 end if;
 if is_typing is not null then
   insert into private.rafeeq_chat_state as s(user_id,peer_id,typing_until)
   values(me,requested_peer,case when is_typing then now()+interval '12 seconds' else now() end)
   on conflict(user_id,peer_id) do update set typing_until=excluded.typing_until
   where (is_typing and (s.typing_until is null or s.typing_until<now()+interval '8 seconds')) or (not is_typing and s.typing_until>now());
 end if;
 return query select s.read_at,s.read_id,coalesce(s.typing_until>now(),false)
 from (select 1) x left join private.rafeeq_chat_state s on s.user_id=requested_peer and s.peer_id=me;
end $$;
revoke all on function public.rafeeq_chat_signal(uuid,uuid,boolean) from public,anon;
grant execute on function public.rafeeq_chat_signal(uuid,uuid,boolean) to authenticated;
