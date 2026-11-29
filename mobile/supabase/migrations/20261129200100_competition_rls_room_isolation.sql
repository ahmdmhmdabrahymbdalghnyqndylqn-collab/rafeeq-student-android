-- Avoid querying competition_players directly from its own RLS policy.  A
-- private SECURITY DEFINER predicate performs the indexed membership lookup
-- once and keeps every competition read scoped to the caller's own room.
create or replace function private.is_competition_player(requested_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.competition_players player
      where player.room_id = requested_room_id
        and player.user_id = (select auth.uid())
    )
$$;

revoke all on function private.is_competition_player(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_competition_player(uuid) to authenticated;

drop policy if exists "rooms_visible_to_player" on public.competition_rooms;
create policy "rooms_visible_to_player"
  on public.competition_rooms
  for select
  to authenticated
  using (
    creator_id = (select auth.uid())
    or (select private.is_competition_player(id))
    or (select public.is_admin())
  );

drop policy if exists "players_visible_to_player" on public.competition_players;
create policy "players_visible_to_player"
  on public.competition_players
  for select
  to authenticated
  using (
    (select private.is_competition_player(competition_players.room_id))
    or (select public.is_admin())
  );

drop policy if exists "competition_chat_player_or_admin_read" on public.competition_messages;
create policy "competition_chat_player_or_admin_read"
  on public.competition_messages
  for select
  to authenticated
  using (
    (select private.is_competition_player(competition_messages.room_id))
    or (select public.is_admin())
  );

drop policy if exists "competition_chat_active_player_send" on public.competition_messages;
create policy "competition_chat_active_player_send"
  on public.competition_messages
  for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and (select private.is_competition_player(competition_messages.room_id))
    and exists (
      select 1
      from public.competition_rooms room
      where room.id = competition_messages.room_id
        and room.status in ('active', 'finished')
    )
  );

drop policy if exists "competition_questions_visible_to_players" on public.competition_questions;
create policy "competition_questions_visible_to_players"
  on public.competition_questions
  for select
  to authenticated
  using (
    (select private.is_competition_player(competition_questions.room_id))
    or (select public.is_admin())
  );

drop policy if exists "competition_answers_visible_to_owner_or_finished_players" on public.competition_answers;
create policy "competition_answers_visible_to_owner_or_finished_players"
  on public.competition_answers
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      (select private.is_competition_player(competition_answers.room_id))
      and exists (
        select 1
        from public.competition_rooms room
        where room.id = competition_answers.room_id
          and room.status = 'finished'
      )
    )
    or (select public.is_admin())
  );

