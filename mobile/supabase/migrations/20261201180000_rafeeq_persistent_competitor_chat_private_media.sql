alter table public.competition_messages add column if not exists kind text not null default 'text', add column if not exists attachment_path text, add column if not exists attachment_name text, add column if not exists attachment_mime text, add column if not exists attachment_size integer;
alter table public.competition_messages add constraint rafeeq_message_attachment_shape check ((kind='text' and attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null) or (kind in ('image','file','audio') and attachment_path like room_id::text||'/'||sender_id::text||'/%' and length(attachment_path)<=300 and length(attachment_name) between 1 and 180 and attachment_size between 1 and 10485760 and attachment_mime in ('image/jpeg','image/png','image/webp','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','audio/mp4','audio/m4a','audio/aac','audio/mpeg','audio/wav')));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('rafeeq-chat','rafeeq-chat',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','audio/mp4','audio/m4a','audio/aac','audio/mpeg','audio/wav']) on conflict(id) do nothing;
create or replace function private.rafeeq_chat_room_from_path(path text) returns uuid language sql immutable set search_path='' as $$
select case when split_part(path,'/',1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then split_part(path,'/',1)::uuid end
$$;
grant execute on function private.rafeeq_chat_room_from_path(text) to authenticated;
create policy rafeeq_chat_storage_send on storage.objects for insert to authenticated with check(bucket_id='rafeeq-chat' and split_part(name,'/',2)=auth.uid()::text and private.is_competition_player(private.rafeeq_chat_room_from_path(name)) and exists(select 1 from public.competition_rooms r where r.id=private.rafeeq_chat_room_from_path(name) and r.status in ('active','finished')));
create policy rafeeq_chat_storage_read on storage.objects for select to authenticated using(bucket_id='rafeeq-chat' and private.is_competition_player(private.rafeeq_chat_room_from_path(name)) and (split_part(name,'/',2)=auth.uid()::text or exists(select 1 from public.competition_messages m where m.attachment_path=name and m.room_id=private.rafeeq_chat_room_from_path(name))));
create policy rafeeq_chat_storage_cleanup on storage.objects for delete to authenticated using(bucket_id='rafeeq-chat' and split_part(name,'/',2)=auth.uid()::text and private.is_competition_player(private.rafeeq_chat_room_from_path(name)) and not exists(select 1 from public.competition_messages m where m.attachment_path=name));
create table if not exists public.rafeeq_presence(user_id uuid primary key references public.profiles(id) on delete cascade,last_seen timestamptz not null default now());
alter table public.rafeeq_presence enable row level security;
revoke all on public.rafeeq_presence from anon,authenticated;
create or replace function public.rafeeq_touch_presence(is_online boolean)
returns void language plpgsql security definer set search_path='' as $$
begin if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
insert into public.rafeeq_presence(user_id,last_seen) values(auth.uid(),case when is_online then now() else now()-interval '5 minutes' end) on conflict(user_id) do update set last_seen=excluded.last_seen;
end;$$;
revoke all on function public.rafeeq_touch_presence(boolean) from public,anon;grant execute on function public.rafeeq_touch_presence(boolean) to authenticated;
create or replace function public.rafeeq_chat_contacts()
returns table(peer_id uuid,display_name text,country_code text,room_id uuid,online boolean,last_seen timestamptz,match_count bigint)
language sql stable security definer set search_path='' as $$
with pairs as(select other.user_id peer,r.id rid,r.created_at, count(*) over(partition by other.user_id) matches,row_number() over(partition by other.user_id order by r.created_at desc,r.id) rn from public.competition_players me join public.competition_players other on other.room_id=me.room_id and other.user_id<>me.user_id join public.competition_rooms r on r.id=me.room_id where me.user_id=auth.uid() and r.status in ('active','finished'))
select p.peer,pr.display_name,pr.country_code,p.rid,coalesce(s.last_seen>now()-interval '75 seconds',false),s.last_seen,p.matches from pairs p join public.profiles pr on pr.id=p.peer left join public.rafeeq_presence s on s.user_id=p.peer where p.rn=1 order by p.created_at desc limit 200
$$;
revoke all on function public.rafeeq_chat_contacts() from public,anon;grant execute on function public.rafeeq_chat_contacts() to authenticated;
create or replace function public.rafeeq_chat_messages(requested_peer uuid, before_time timestamptz default null,before_id uuid default null)
returns table(id uuid,room_id uuid,sender_id uuid,content text,created_at timestamptz,kind text,attachment_path text,attachment_name text,attachment_mime text,attachment_size integer)
language sql stable security definer set search_path='' as $$
select m.id,m.room_id,m.sender_id,m.content,m.created_at,m.kind,m.attachment_path,m.attachment_name,m.attachment_mime,m.attachment_size from public.competition_messages m join public.competition_rooms r on r.id=m.room_id
where auth.uid() is not null and requested_peer<>auth.uid() and r.status in ('active','finished') and exists(select 1 from public.competition_players p where p.room_id=m.room_id and p.user_id=auth.uid()) and exists(select 1 from public.competition_players p where p.room_id=m.room_id and p.user_id=requested_peer) and (before_time is null or (m.created_at,m.id)<(before_time,before_id)) order by m.created_at desc,m.id desc limit 100
$$;
revoke all on function public.rafeeq_chat_messages(uuid,timestamptz,uuid) from public,anon;grant execute on function public.rafeeq_chat_messages(uuid,timestamptz,uuid) to authenticated;
