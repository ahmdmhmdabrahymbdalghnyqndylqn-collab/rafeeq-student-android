do $migration$ declare s text;before text;begin
select pg_get_functiondef('public.join_competition(text,uuid,text,smallint)'::regprocedure) into s;before:=s;
s:=replace(s,'and (requested_scope=''subject'' or room.study_track=caller_track)','');
s:=replace(s,'requested_scope=''all'' and room.country_code=caller_country and room.subject_id is null','requested_scope=''all'' and room.subject_id is null and private.shared_competition_subjects(caller_country,caller_track,room.country_code,room.study_track)');
if s=before then raise exception 'Legacy function source changed';end if;
execute s;
end;$migration$;