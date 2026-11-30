alter table public.study_tasks add column if not exists subject_label text;
create or replace function public.rafeeq_add_study_task(task_id uuid, task_title text, task_subject text, starts timestamptz, ends timestamptz)
returns void language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Authentication required'; end if;
  insert into public.study_plans(id,user_id,title,start_date,end_date)
  values(owner_id,owner_id,'جدولي',starts::date,ends::date)
  on conflict(id) do update set start_date=least(public.study_plans.start_date, excluded.start_date),end_date=greatest(public.study_plans.end_date,excluded.end_date);
  insert into public.study_tasks(id,plan_id,user_id,title,subject_label,starts_at,ends_at)
  values(task_id,owner_id,owner_id,task_title,task_subject,starts,ends);
end $$;
revoke all on function public.rafeeq_add_study_task(uuid,text,text,timestamptz,timestamptz) from public,anon;
grant execute on function public.rafeeq_add_study_task(uuid,text,text,timestamptz,timestamptz) to authenticated;
