-- Never silently return an existing all-subject or unrelated room for a specific request.
do $change$
declare
  definition text:=pg_get_functiondef('public.join_scoped_competition(text,uuid,text,smallint,text,text)'::regprocedure);
  oldpart text:='if rid is not null then return rid;end if;';
  newpart text:=$guard$
  if rid is not null then
    if not exists (
      select 1 from public.competition_rooms r
      left join public.subjects s on s.id=r.subject_id
      where r.id=rid and r.match_scope=requested_scope
      and (requested_scope='all' or lower(btrim(s.name_en))=subject_name)
      and r.difficulty=requested_difficulty and r.max_questions=requested_question_count
      and lower(btrim(r.unit_label))=lower(u) and lower(btrim(r.lesson_label))=lower(l)
    ) then
      raise exception 'لديك منافسة نشطة بإعدادات مختلفة. أكملها أو ألغها أولًا.';
    end if;
    return rid;
  end if;
  $guard$;
begin
  if position(oldpart in definition)=0 then raise exception 'Unexpected queue function';end if;
  execute replace(definition,oldpart,newpart);
end $change$;
