-- Security and performance hardening for the Rafeeq schema.  This migration
-- intentionally changes only the tables created for Rafeeq; it does not touch
-- the existing Nomi, Yoyo, or earlier Rafeeq tables in this shared project.

-- Never inherit a caller-controlled schema search path in trigger or
-- SECURITY DEFINER code.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  )
$$;

-- Make intended access explicit.  These RPCs still enforce their own caller
-- checks; the service-only round writer is never callable by an APK user.
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.admin_dashboard_metrics() from public, anon;
revoke execute on function public.join_competition(text, uuid, text, smallint) from public, anon;
revoke execute on function public.submit_competition_answer(uuid, uuid, smallint) from public, anon;
revoke execute on function public.store_competition_round(uuid, jsonb) from public, anon, authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_dashboard_metrics() to authenticated;
grant execute on function public.join_competition(text, uuid, text, smallint) to authenticated;
grant execute on function public.submit_competition_answer(uuid, uuid, smallint) to authenticated;
grant execute on function public.store_competition_round(uuid, jsonb) to service_role;

-- Explicit deny-by-default table policies document that answer keys and role
-- grants are reachable only through trusted server-side logic.
create policy "exam_answer_keys_service_only"
  on private.exam_answer_keys
  for all
  to service_role
  using (true)
  with check (true);

create policy "admin_users_admin_read"
  on public.admin_users
  for select
  to authenticated
  using ((select public.is_admin()));

-- Combine overlapping SELECT rules so each request evaluates one policy.
drop policy if exists "competition_chat_player_read" on public.competition_messages;
drop policy if exists "competition_chat_admin_read" on public.competition_messages;
create policy "competition_chat_player_or_admin_read"
  on public.competition_messages
  for select
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.competition_players player
      where player.room_id = competition_messages.room_id
        and player.user_id = (select auth.uid())
    )
  );

drop policy if exists "books_read_active" on public.library_books;
drop policy if exists "books_admin_write" on public.library_books;
create policy "books_read_active_or_admin"
  on public.library_books
  for select
  to authenticated
  using (active or (select public.is_admin()));
create policy "books_admin_insert"
  on public.library_books
  for insert
  to authenticated
  with check ((select public.is_admin()));
create policy "books_admin_update"
  on public.library_books
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy "books_admin_delete"
  on public.library_books
  for delete
  to authenticated
  using ((select public.is_admin()));

drop policy if exists "subjects_read_active" on public.subjects;
drop policy if exists "subjects_admin_write" on public.subjects;
create policy "subjects_read_active_or_admin"
  on public.subjects
  for select
  to authenticated
  using (active or (select public.is_admin()));
create policy "subjects_admin_insert"
  on public.subjects
  for insert
  to authenticated
  with check ((select public.is_admin()));
create policy "subjects_admin_update"
  on public.subjects
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy "subjects_admin_delete"
  on public.subjects
  for delete
  to authenticated
  using ((select public.is_admin()));

-- Index every Rafeeq foreign key that is not already covered by an existing
-- query index.  This keeps matchmaking, moderation, and cascade deletes fast.
create index if not exists exam_answer_keys_room_idx
  on private.exam_answer_keys (room_id);
create index if not exists admin_users_granted_by_idx
  on public.admin_users (granted_by)
  where granted_by is not null;
create index if not exists competition_answers_user_idx
  on public.competition_answers (user_id);
create index if not exists competition_messages_sender_idx
  on public.competition_messages (sender_id);
create index if not exists competition_rooms_creator_idx
  on public.competition_rooms (creator_id);
create index if not exists competition_rooms_subject_idx
  on public.competition_rooms (subject_id)
  where subject_id is not null;
create index if not exists library_events_user_idx
  on public.library_events (user_id)
  where user_id is not null;
create index if not exists security_events_reviewed_by_idx
  on public.security_events (reviewed_by)
  where reviewed_by is not null;
create index if not exists study_plans_user_idx
  on public.study_plans (user_id);
create index if not exists study_tasks_plan_idx
  on public.study_tasks (plan_id);
create index if not exists study_tasks_subject_idx
  on public.study_tasks (subject_id)
  where subject_id is not null;
create index if not exists teacher_messages_user_idx
  on public.teacher_messages (user_id);
create index if not exists teacher_threads_user_idx
  on public.teacher_threads (user_id);
create index if not exists teacher_threads_subject_idx
  on public.teacher_threads (subject_id)
  where subject_id is not null;

