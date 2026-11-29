-- A student can resume one open room, but cannot enqueue or start several
-- rounds in parallel.  Besides making the experience clearer, this stops one
-- account from repeatedly triggering question generation.
create or replace function public.join_competition(
  requested_scope text,
  requested_subject_id uuid,
  requested_difficulty text,
  requested_question_count smallint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  caller_country text;
  caller_track text;
  matched_room_id uuid;
begin
  if caller_id is null then raise exception 'Authentication is required.' using errcode = '42501'; end if;
  if requested_scope is null or requested_scope not in ('subject', 'all') then raise exception 'Invalid competition scope.' using errcode = '22023'; end if;
  if requested_difficulty is null or requested_difficulty not in ('easy', 'medium', 'hard') then raise exception 'Invalid competition difficulty.' using errcode = '22023'; end if;
  if requested_question_count is null or requested_question_count not between 5 and 40 then raise exception 'Invalid question count.' using errcode = '22023'; end if;
  if (requested_scope = 'subject' and requested_subject_id is null) or (requested_scope = 'all' and requested_subject_id is not null) then
    raise exception 'The selected subject does not match the competition scope.' using errcode = '22023';
  end if;

  select profile.country_code, profile.study_track into caller_country, caller_track
  from public.profiles profile where profile.id = caller_id;
  if caller_country is null then raise exception 'Complete the student profile first.' using errcode = 'P0001'; end if;

  if requested_subject_id is not null and not exists (
    select 1 from public.subjects subject
    where subject.id = requested_subject_id
      and subject.active
      and subject.country_code = caller_country
      and subject.study_track = caller_track
  ) then raise exception 'The selected subject is unavailable for this student.' using errcode = '22023'; end if;

  -- The user lock closes a race where the same account requests two different
  -- queues concurrently.  It is held only for this short transaction.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('competition-player:' || caller_id::text, 0)
  );

  select player.room_id into matched_room_id
  from public.competition_players player
  join public.competition_rooms room on room.id = player.room_id
  where player.user_id = caller_id
    and room.status in ('active', 'waiting')
  order by case room.status when 'active' then 0 else 1 end, room.created_at
  limit 1;
  if matched_room_id is not null then return matched_room_id; end if;

  -- Serialize only an identical queue key; this prevents two students joining
  -- the same waiting room at the same time without locking unrelated queues.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    caller_country || ':' || caller_track || ':' || requested_scope || ':' || coalesce(requested_subject_id::text, '-') || ':' || requested_difficulty || ':' || requested_question_count::text,
    0
  ));

  select room.id into matched_room_id
  from public.competition_rooms room
  where room.status = 'waiting'
    and room.country_code = caller_country
    and room.study_track = caller_track
    and room.match_scope = requested_scope
    and room.subject_id is not distinct from requested_subject_id
    and room.difficulty = requested_difficulty
    and room.max_questions = requested_question_count
    and room.creator_id <> caller_id
  order by room.created_at
  limit 1
  for update skip locked;

  if matched_room_id is null then
    insert into public.competition_rooms (creator_id, subject_id, country_code, study_track, match_scope, difficulty, max_questions)
    values (caller_id, requested_subject_id, caller_country, caller_track, requested_scope, requested_difficulty, requested_question_count)
    returning id into matched_room_id;
    insert into public.competition_players (room_id, user_id) values (matched_room_id, caller_id);
  else
    insert into public.competition_players (room_id, user_id) values (matched_room_id, caller_id)
    on conflict (room_id, user_id) do nothing;
    update public.competition_rooms
      set status = 'active', started_at = pg_catalog.now()
      where id = matched_room_id and status = 'waiting';
  end if;

  return matched_room_id;
end;
$$;

revoke all on function public.join_competition(text, uuid, text, smallint) from public;
grant execute on function public.join_competition(text, uuid, text, smallint) to authenticated;
