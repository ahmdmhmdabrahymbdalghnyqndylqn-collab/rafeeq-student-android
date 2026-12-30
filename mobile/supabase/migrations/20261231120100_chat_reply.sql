alter table public.competition_messages drop constraint competition_messages_content_check,add constraint competition_messages_content_check check(char_length(trim(content)) between 1 and 4096);
alter table public.competition_messages add column reply_parent uuid references public.competition_messages(id) on delete set null;
create index chat45_parent on public.competition_messages(reply_parent) where reply_parent is not null;
create function private.chat45_reply() returns trigger language plpgsql security definer set search_path='' as $$
declare parent_id uuid;
begin
new.reply_parent=null;
if new.content ~ '^@reply:[a-f0-9-]{36}:' then
 parent_id=substring(new.content,8,36)::uuid;
 if exists(select 1 from public.competition_messages m join public.competition_players a on a.room_id=m.room_id and a.user_id=new.sender_id join public.competition_players b on b.room_id=m.room_id and b.user_id<>new.sender_id join public.competition_players c on c.room_id=new.room_id and c.user_id=b.user_id where m.id=parent_id) then
 new.reply_parent=parent_id;
 end if;
 new.content=substring(new.content,45);
end if;
return new;
end$$;
create trigger chat45_reply before insert on public.competition_messages for each row execute function private.chat45_reply();
do $$declare def text:=pg_get_functiondef('public.chat45(uuid,text,uuid,text,uuid[])'::regprocedure);begin
execute replace(def,'''reactions'',concat_ws','''parent'',m.reply_parent,''reactions'',concat_ws');end$$;
