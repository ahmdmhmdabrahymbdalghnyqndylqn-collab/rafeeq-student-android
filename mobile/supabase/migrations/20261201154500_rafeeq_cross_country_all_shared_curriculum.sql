-- Both countries can compete in all-subject mode, using only subjects shared by the two curricula.
create or replace function private.shared_competition_subjects(a_country text,a_track text,b_country text,b_track text)
returns boolean language sql stable set search_path='' as $$
select exists(select 1 from public.subjects a join public.subjects b on lower(btrim(a.name_en))=lower(btrim(b.name_en)) where a.active and b.active and a.country_code=a_country and a.study_track=a_track and b.country_code=b_country and b.study_track=b_track);
$$;
revoke all on function private.shared_competition_subjects(text,text,text,text) from public,anon,authenticated;
do $migration$ declare s text; before text; begin
 select pg_get_functiondef('public.join_scoped_competition(text,uuid,text,smallint,text,text)'::regprocedure) into s;before:=s;
 s:=replace(s,'requested_scope=''all'' and r.country_code=country and r.study_track=track','requested_scope=''all'' and private.shared_competition_subjects(country,track,r.country_code,r.study_track)');
 if s=before then raise exception 'Scoped join source changed';end if;execute s;
 select pg_get_functiondef('public.waiting_competitions()'::regprocedure) into s;before:=s;
 s:=replace(s,'r.match_scope=''all'' and r.country_code=me.country_code and r.study_track=me.study_track','r.match_scope=''all'' and private.shared_competition_subjects(me.country_code,me.study_track,r.country_code,r.study_track)');
 if s=before then raise exception 'Waiting list source changed';end if;execute s;
end;$migration$;
-- Server-only shared curriculum lookup for a mixed round.
create or replace function public.competition_shared_subject_names(requested_room_id uuid)
returns table(name_ar text,name_en text) language sql stable security definer set search_path='' as $$
 select distinct s.name_ar,s.name_en from public.competition_rooms r join public.subjects s on s.country_code=r.country_code and s.study_track=r.study_track and s.active
 where r.id=requested_room_id and r.match_scope='all' and not exists(
 select 1 from public.competition_players cp join public.profiles p on p.id=cp.user_id where cp.room_id=r.id and not exists(select 1 from public.subjects x where x.active and x.country_code=p.country_code and x.study_track=p.study_track and lower(btrim(x.name_en))=lower(btrim(s.name_en))))
 order by s.name_en;
$$;
revoke all on function public.competition_shared_subject_names(uuid) from public,anon,authenticated;
grant execute on function public.competition_shared_subject_names(uuid) to service_role;
