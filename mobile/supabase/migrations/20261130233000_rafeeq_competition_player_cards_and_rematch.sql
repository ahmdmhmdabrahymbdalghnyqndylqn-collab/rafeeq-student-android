-- Limit identity exposure to students who are in the same competition.
create or replace function public.competition_player_cards(requested_room_id uuid)
returns table(user_id uuid,score integer,display_name text,country_code text)
language sql stable security definer set search_path=''
as $$
 select cp.user_id,cp.score,p.display_name,p.country_code
 from public.competition_players cp join public.profiles p on p.id=cp.user_id
 where cp.room_id=requested_room_id and (select private.is_competition_player(requested_room_id))
 order by cp.joined_at
$$;
revoke all on function public.competition_player_cards(uuid) from public,anon;
grant execute on function public.competition_player_cards(uuid) to authenticated;

create or replace function private.can_read_competition_avatar(object_name text)
returns boolean language sql stable security definer set search_path=''
as $$
 select (select auth.uid()) is not null and exists(
 select 1 from public.competition_players me
 join public.competition_players other on other.room_id=me.room_id
 join public.competition_rooms r on r.id=me.room_id
 where me.user_id=(select auth.uid()) and other.user_id::text||'.jpg'=object_name
 and (r.status='active' or (r.status='finished' and r.finished_at>pg_catalog.now()-interval '1 day'))
 )
$$;
revoke all on function private.can_read_competition_avatar(text) from public,anon;
grant execute on function private.can_read_competition_avatar(text) to authenticated;
drop policy if exists rafeeq_competition_avatar_read on storage.objects;
create policy rafeeq_competition_avatar_read on storage.objects for select to authenticated
using(bucket_id='rafeeq-avatars' and (select private.can_read_competition_avatar(name)));

-- Explicit departure ends the current match for both players; no answers are erased.
create or replace function public.leave_competition(requested_room_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare changed integer; caller uuid:=(select auth.uid());
begin
 if caller is null or not (select private.is_competition_player(requested_room_id)) then
   raise exception 'Not a player in this competition' using errcode='42501';
 end if;
 update public.competition_rooms set status='cancelled',finished_at=pg_catalog.now()
 where id=requested_room_id and status in ('active','waiting');
 get diagnostics changed=row_count;
 return changed=1 or exists(select 1 from public.competition_rooms where id=requested_room_id and status in ('finished','cancelled'));
end;
$$;
revoke all on function public.leave_competition(uuid) from public,anon;
grant execute on function public.leave_competition(uuid) to authenticated;

-- A deadline that passes must not trap either student in an active match.
create or replace function public.finish_expired_competition(requested_room_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare changed integer;
begin
 if not (select private.is_competition_player(requested_room_id)) then return false; end if;
 update public.competition_rooms set status='finished',finished_at=pg_catalog.now()
 where id=requested_room_id and status='active' and answer_deadline_at<=pg_catalog.now();
 get diagnostics changed=row_count;
 return changed=1;
end;
$$;
revoke all on function public.finish_expired_competition(uuid) from public,anon;
grant execute on function public.finish_expired_competition(uuid) to authenticated;
