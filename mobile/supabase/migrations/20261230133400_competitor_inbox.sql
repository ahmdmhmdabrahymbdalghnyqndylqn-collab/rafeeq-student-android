-- Only existing two-player conversations survive a cancelled match.
create or replace function private.rafeeq_chat_continues(rid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.competition_players me join public.competition_players peer
 on peer.room_id=me.room_id and peer.user_id<>me.user_id
 where me.room_id=rid and me.user_id=auth.uid())
 and exists(select 1 from public.competition_messages where room_id=rid)
$$;
revoke all on function private.rafeeq_chat_continues(uuid) from public,anon;
grant execute on function private.rafeeq_chat_continues(uuid) to authenticated;
do $$
declare f regprocedure; def text; updated text;
begin
 foreach f in array array['public.rafeeq_chat_contacts()'::regprocedure,'public.rafeeq_chat_messages(uuid,timestamptz,uuid)'::regprocedure,'public.rafeeq_chat_signal(uuid,uuid,boolean)'::regprocedure,'private.rafeeq_has_chat_peer(uuid,uuid)'::regprocedure] loop
 def:=pg_get_functiondef(f);
 updated:=replace(def,'r.status in (''active'',''finished'')','(r.status in (''active'',''finished'') or (r.status=''cancelled'' and private.rafeeq_chat_continues(r.id)))');
 if def=updated then raise exception 'unexpected chat function %',f;end if;
 execute updated;
 end loop;
end $$;
alter policy competition_chat_active_player_send on public.competition_messages with check (
 sender_id=(select auth.uid()) and private.is_competition_player(room_id)
 and exists(select 1 from public.competition_rooms r where r.id=competition_messages.room_id
 and (r.status in ('active','finished') or (r.status='cancelled' and private.rafeeq_chat_continues(r.id)))));
alter policy rafeeq_chat_storage_send on storage.objects with check (
 bucket_id='rafeeq-chat' and split_part(name,'/',2)=auth.uid()::text
 and private.is_competition_player(private.rafeeq_chat_room_from_path(name))
 and exists(select 1 from public.competition_rooms r where r.id=private.rafeeq_chat_room_from_path(name)
 and (r.status in ('active','finished') or (r.status='cancelled' and private.rafeeq_chat_continues(r.id)))));
create index if not exists competition_inbox_recent on public.competition_messages(room_id,created_at desc,id desc);
create or replace function public.rafeeq_inbox() returns table(id uuid,peer uuid,sender text,preview text,created_at timestamptz)
language sql security definer stable set search_path='' as $$
 select m.id,m.sender_id,p.display_name::text,case when m.kind='text' then left(m.content,140) else 'مرفق' end,m.created_at
 from public.competition_players me join public.competition_messages m on m.room_id=me.room_id
 join public.profiles p on p.id=m.sender_id
 left join private.rafeeq_chat_state s on s.user_id=me.user_id and s.peer_id=m.sender_id
 where me.user_id=(select auth.uid()) and m.sender_id<>me.user_id
 and (s.read_at is null or (m.created_at,m.id)>(s.read_at,s.read_id))
 and m.created_at>now()-interval '7 days'
 order by m.created_at desc,m.id desc limit 50
$$;
revoke all on function public.rafeeq_inbox() from public,anon;
grant execute on function public.rafeeq_inbox() to authenticated;
