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
  waiting_room_id uuid;
  caller_subject_name text;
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

  if requested_subject_id is not null then
    select pg_catalog.lower(pg_catalog.btrim(name_en)) into caller_subject_name from public.subjects where id=requested_subject_id;
  end if;

  -- The user lock closes a race where the same account requests two different
  -- queues concurrently.  It is held only for this short transaction.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('competition-player:' || caller_id::text, 0)
  );

  -- Active rounds always resume; waiting rounds may be re-matched safely.
  select player.room_id into matched_room_id
  from public.competition_players player join public.competition_rooms room on room.id=player.room_id
  where player.user_id=caller_id and room.status='active'
  order by room.created_at limit 1;
  if matched_room_id is not null then return matched_room_id; end if;

  -- Use one shared key for the same subject in EG and JO. All-subject
  -- challenges retain the original country and curriculum restriction.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'competition-v2:' || (case when requested_scope='subject' then caller_subject_name else caller_country end)
    || ':' || caller_track || ':' || requested_scope || ':' || requested_difficulty || ':' || requested_question_count::text,0));

  -- Retain existing wait history, but do not let abandoned or mismatched
  -- queues trap the same student indefinitely. The row lock prevents races.
  select room.id into waiting_room_id
    from public.competition_rooms room join public.competition_players player on player.room_id=room.id
    where player.user_id=caller_id and room.status='waiting'
    order by room.created_at limit 1 for update of room;
  -- An opponent may have joined while we waited for the lock.
  select player.room_id into matched_room_id
    from public.competition_players player join public.competition_rooms room on room.id=player.room_id
    where player.user_id=caller_id and room.status='active'
    order by room.created_at limit 1;
  if matched_room_id is not null then return matched_room_id; end if;

  select room.id into matched_room_id
  from public.competition_rooms room
  where room.status='waiting'
    and room.created_at >= pg_catalog.now()-interval '30 minutes'
    and room.study_track=caller_track
    and room.match_scope=requested_scope
    and ((requested_scope='all' and room.country_code=caller_country and room.subject_id is null)
      or (requested_scope='subject' and exists (
        select 1 from public.subjects s where s.id=room.subject_id and s.active
          and pg_catalog.lower(pg_catalog.btrim(s.name_en))=caller_subject_name)))
    and room.difficulty=requested_difficulty
    and room.max_questions=requested_question_count
    and room.creator_id<>caller_id
    and (select count(*) from public.competition_players pp where pp.room_id=room.id)=1
  order by room.created_at limit 1 for update skip locked;

  if waiting_room_id is not null then
    if matched_room_id is null and exists (
      select 1 from public.competition_rooms r where r.id=waiting_room_id
        and r.created_at>=pg_catalog.now()-interval '30 minutes'
        and r.country_code=caller_country and r.study_track=caller_track
        and r.match_scope=requested_scope and r.subject_id is not distinct from requested_subject_id
        and r.difficulty=requested_difficulty and r.max_questions=requested_question_count
    ) then return waiting_room_id; end if;
    update public.competition_rooms set status='cancelled',finished_at=pg_catalog.now()
      where id=waiting_room_id and creator_id=caller_id and status='waiting';
  end if;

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

revoke execute on function public.join_competition(text,uuid,text,smallint) from public,anon;
grant execute on function public.join_competition(text,uuid,text,smallint) to authenticated;

create or replace function public.cancel_waiting_competition(requested_room_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare caller_id uuid := (select auth.uid()); changed integer;
begin
 if caller_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 update public.competition_rooms set status='cancelled',finished_at=pg_catalog.now()
 where id=requested_room_id and status='waiting' and creator_id=caller_id
 and exists(select 1 from public.competition_players p where p.room_id=requested_room_id and p.user_id=caller_id);
 get diagnostics changed=row_count;
 return changed=1;
end;
$$;
revoke all on function public.cancel_waiting_competition(uuid) from public,anon;
grant execute on function public.cancel_waiting_competition(uuid) to authenticated;
