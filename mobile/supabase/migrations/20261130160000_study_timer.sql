alter table public.study_tasks add column if not exists studied_seconds integer not null default 0, add column if not exists timer_started_at timestamptz;
create unique index if not exists one_running_study_timer on public.study_tasks(user_id) where timer_started_at is not null;
create or replace function public.rafeeq_study_timer(task uuid, action text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if action not in ('start','pause','finish') or auth.uid() is null then raise exception 'Invalid study session'; end if;
 update public.study_tasks set
 studied_seconds=studied_seconds+case when action<>'start' and timer_started_at is not null then greatest(0,extract(epoch from now()-timer_started_at)::integer) else 0 end,
 timer_started_at=case when action='start' then coalesce(timer_started_at,now()) end,
 status=case when action='finish' then 'completed'::public.plan_task_status else status end
 where id=task and user_id=auth.uid() and status<>'completed';
 if not found then raise exception 'Session unavailable'; end if;
end $$;
revoke all on function public.rafeeq_study_timer(uuid,text) from public,anon;
grant execute on function public.rafeeq_study_timer(uuid,text) to authenticated;
