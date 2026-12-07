-- Send a ready notification only to the other verified player in an active room.
-- Tokens remain in the private schema and this function is callable only by service_role.
create or replace function public.rafeeq_competition_ready_recipients(
  requested_room_id uuid,
  requesting_user uuid
)
returns table(token text, peer_id uuid)
language sql
security definer
set search_path = ''
as $function$
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  return query
  select devices.token, players.user_id
  from public.competition_players as players
  join private.rafeeq_push_devices as devices
    on devices.user_id = players.user_id
  where players.room_id = requested_room_id
    and players.user_id <> requesting_user
    and exists (
      select 1
      from public.competition_players as actor
      where actor.room_id = requested_room_id
        and actor.user_id = requesting_user
    )
    and exists (
      select 1
      from public.competition_rooms as rooms
      where rooms.id = requested_room_id
        and rooms.status = 'active'
    );
$function$;

revoke all on function public.rafeeq_competition_ready_recipients(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.rafeeq_competition_ready_recipients(uuid, uuid)
  to service_role;
