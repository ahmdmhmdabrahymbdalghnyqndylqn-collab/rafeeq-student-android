create table private.chat45_preferences(owner_id uuid references public.profiles on delete cascade,peer_id uuid references public.profiles on delete cascade,muted boolean default false,recording_until timestamptz,primary key(owner_id,peer_id));
create table private.chat45_marks(mid uuid references public.competition_messages on delete cascade,uid uuid references public.profiles on delete cascade,emoji text,edited boolean default false,removed boolean default false,seen timestamptz,primary key(mid,uid));
alter table private.chat45_preferences enable row level security;
alter table private.chat45_marks enable row level security;
create or replace function public.chat45(peer uuid,op text default 'state',target uuid default null,val text default '',ids uuid[] default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); msg public.competition_messages; result jsonb;
begin
if not private.rafeeq_has_chat_peer(me,peer) or me is null or peer is null or me=peer or cardinality(ids)>100 then raise exception 'invalid peer'; end if;
if op in ('mute','voice') then
 insert into private.chat45_preferences(owner_id,peer_id) values(me,peer) on conflict do nothing;
 if op='mute' then update private.chat45_preferences set muted=val='1' where owner_id=me and peer_id=peer;
 else update private.chat45_preferences set recording_until=case when val='1' then now()+interval '14 seconds' end where owner_id=me and peer_id=peer; end if;
 return '{}'::jsonb;
end if;
if op in ('edit','remove','react') then
 select m.* into msg from public.competition_messages m join public.competition_players a on a.room_id=m.room_id and a.user_id=me join public.competition_players b on b.room_id=m.room_id and b.user_id=peer where m.id=target and m.sender_id in (me,peer) for update of m;
 if not found or exists(select 1 from private.chat45_marks where mid=target and removed) then raise exception 'unavailable';end if;
 if op='react' then
 if val not in ('❤️','👍','😂','😮','😢','🙏') then raise exception 'invalid';end if;
 insert into private.chat45_marks as z(mid,uid,emoji) values(target,me,val) on conflict(mid,uid) do update set emoji=case when z.emoji=val then null else val end;
 else
 if msg.sender_id<>me then raise exception 'not owner';end if;
 if op='edit' then
 if msg.kind<>'text' then raise exception 'invalid';end if;
 update public.competition_messages set content=trim(val) where id=target;
 else
 update public.competition_messages set content='تم حذف الرسالة',kind='text',attachment_path=null,attachment_name=null,attachment_mime=null,attachment_size=null where id=target;
 delete from private.chat45_marks where mid=target;
 end if;
 insert into private.chat45_marks(mid,uid,edited,removed) values(target,me,op='edit',op='remove') on conflict(mid,uid) do update set edited=excluded.edited,removed=excluded.removed;
 end if;
 return '{}'::jsonb;
end if;
if op='read' then
 insert into private.chat45_marks(mid,uid,seen) select m.id,me,now() from public.competition_messages m join public.competition_players a on a.room_id=m.room_id and a.user_id=me where m.id=any(ids) and m.sender_id=peer on conflict(mid,uid) do update set seen=excluded.seen where private.chat45_marks.seen is null;
end if;
select jsonb_object_agg(m.id,jsonb_build_object('reactions',concat_ws(' ',x.emoji,y.emoji),'edited',case when m.sender_id=me then x.edited else y.edited end,'removed',coalesce(x.removed,false) or coalesce(y.removed,false),'seen',y.seen,'received',d.received_at)) into result
from public.competition_messages m join public.competition_players a on a.room_id=m.room_id and a.user_id=me join public.competition_players b on b.room_id=m.room_id and b.user_id=peer left join private.chat45_marks x on x.mid=m.id and x.uid=me left join private.chat45_marks y on y.mid=m.id and y.uid=peer left join private.rafeeq_delivery d on d.message_id=m.id and d.recipient=peer where m.id=any(ids);
return jsonb_build_object('items',result,'muted',(select muted from private.chat45_preferences where owner_id=me and peer_id=peer),'voice',(select recording_until>now() from private.chat45_preferences where owner_id=peer and peer_id=me));
end$$;
revoke all on function public.chat45(uuid,text,uuid,text,uuid[]) from public,anon;
grant execute on function public.chat45(uuid,text,uuid,text,uuid[]) to authenticated;
do $$ declare def text:=pg_get_functiondef('public.rafeeq_claim_push(uuid,uuid)'::regprocedure);begin
if position('and d.updated_at>' in def)=0 then raise exception 'unknown claim';end if;
execute replace(def,'and d.updated_at>','and not exists(select 1 from private.chat45_preferences pref where pref.owner_id=p.user_id and pref.peer_id=m.sender_id and pref.muted) and d.updated_at>');
end$$;
