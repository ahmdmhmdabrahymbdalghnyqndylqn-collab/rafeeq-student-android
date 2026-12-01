alter table public.competition_rooms add column if not exists unit_label text not null default '', add column if not exists lesson_label text not null default '', add column if not exists scoped_match boolean not null default false;
create or replace function public.join_scoped_competition(requested_scope text,requested_subject_id uuid,requested_difficulty text,requested_question_count smallint,requested_unit text,requested_lesson text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); country text; track text; subject_name text; rid uuid; old_id uuid; u text:=btrim(coalesce(requested_unit,'')); l text:=btrim(coalesce(requested_lesson,''));
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501';end if;
 if requested_scope not in ('subject','all') or requested_difficulty not in ('easy','medium','hard') or requested_question_count not in (10,15,20) then raise exception 'Invalid settings';end if;
 select country_code,study_track into country,track from public.profiles where id=uid;
 if country is null then raise exception 'Complete profile';end if;
 if requested_scope='subject' then
 select lower(btrim(name_en)) into subject_name from public.subjects where id=requested_subject_id and active and country_code=country and study_track=track;
 if subject_name is null or length(u) not between 1 and 100 or length(l) not between 1 and 100 then raise exception 'Select subject, unit and lesson';end if;
 else requested_subject_id:=null;u:='';l:='';end if;
 -- Serialize the short scoped queue transaction, preventing duplicate waiting rooms and competing joins.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rafeeq-scoped-queue',0));
 update public.competition_rooms r set status='finished',finished_at=now() where r.status='active' and r.answer_deadline_at<=now() and exists(select 1 from public.competition_players p where p.room_id=r.id and p.user_id=uid);
 select r.id into rid from public.competition_rooms r join public.competition_players p on p.room_id=r.id where p.user_id=uid and r.status='active' order by r.created_at limit 1;
 if rid is not null then return rid;end if;
 select r.id into old_id from public.competition_rooms r where r.creator_id=uid and r.status='waiting' order by r.created_at limit 1 for update;
 select r.id into rid from public.competition_rooms r left join public.subjects s on s.id=r.subject_id
 where r.scoped_match and r.status='waiting' and r.created_at>now()-interval '30 minutes' and r.creator_id<>uid and r.match_scope=requested_scope and r.difficulty=requested_difficulty and r.max_questions=requested_question_count
 and lower(btrim(r.unit_label))=lower(u) and lower(btrim(r.lesson_label))=lower(l)
 and ((requested_scope='subject' and s.active and lower(btrim(s.name_en))=subject_name) or (requested_scope='all' and r.country_code=country and r.study_track=track))
 and (select count(*) from public.competition_players p where p.room_id=r.id)=1
 order by r.created_at limit 1 for update of r skip locked;
 if rid is null and old_id is not null and exists(select 1 from public.competition_rooms r where r.id=old_id and r.scoped_match and r.created_at>now()-interval '30 minutes' and r.match_scope=requested_scope and r.subject_id is not distinct from requested_subject_id and r.difficulty=requested_difficulty and r.max_questions=requested_question_count and lower(r.unit_label)=lower(u) and lower(r.lesson_label)=lower(l)) then return old_id;end if;
 update public.competition_rooms set status='cancelled',finished_at=now() where creator_id=uid and status='waiting';
 if rid is null then insert into public.competition_rooms(creator_id,subject_id,country_code,study_track,match_scope,difficulty,max_questions,unit_label,lesson_label,scoped_match) values(uid,requested_subject_id,country,track,requested_scope,requested_difficulty,requested_question_count,u,l,true) returning id into rid;
 insert into public.competition_players(room_id,user_id) values(rid,uid);
 else insert into public.competition_players(room_id,user_id) values(rid,uid);update public.competition_rooms set status='active',started_at=now() where id=rid;end if;
 return rid;
end;$$;
revoke all on function public.join_scoped_competition(text,uuid,text,smallint,text,text) from public,anon;
grant execute on function public.join_scoped_competition(text,uuid,text,smallint,text,text) to authenticated;
create or replace function public.waiting_competitions()
returns table(room_id uuid,display_name text,country_code text,subject_ar text,subject_en text,own_subject_id uuid,scope text,difficulty text,question_count smallint,unit_label text,lesson_label text)
language sql stable security definer set search_path='' as $$
 select r.id,left(p.display_name,60),r.country_code,s.name_ar,s.name_en,own.id,r.match_scope,r.difficulty,r.max_questions,r.unit_label,r.lesson_label
 from public.competition_rooms r join public.profiles p on p.id=r.creator_id join public.profiles me on me.id=auth.uid()
 left join public.subjects s on s.id=r.subject_id
 left join lateral(select x.id from public.subjects x where x.active and x.country_code=me.country_code and x.study_track=me.study_track and lower(btrim(x.name_en))=lower(btrim(s.name_en)) limit 1) own on true
 where r.scoped_match and r.status='waiting' and r.creator_id<>me.id and r.created_at>now()-interval '30 minutes' and ((r.match_scope='subject' and own.id is not null) or (r.match_scope='all' and r.country_code=me.country_code and r.study_track=me.study_track))
 order by r.created_at desc limit 40;
$$;
revoke all on function public.waiting_competitions() from public,anon;grant execute on function public.waiting_competitions() to authenticated;
create or replace function public.competition_review(requested_room_id uuid)
returns table(question_id uuid,correct_option integer,selected_option integer)
language sql stable security definer set search_path='' as $$
 select q.id,idx,case when a.answer ~ '^[0-3]$' then a.answer::integer end
 from public.competition_questions q join public.competition_rooms r on r.id=q.room_id
 join private.exam_answer_keys k on k.room_id=q.room_id and k.question_id=q.id
 cross join generate_series(0,3) idx
 left join public.competition_answers a on a.room_id=q.room_id and a.question_id=q.id and a.user_id=auth.uid()
 where r.id=requested_room_id and r.status='finished' and private.is_competition_player(r.id)
 and k.answer_hash=encode(extensions.digest(r.id::text||':'||q.id::text||':'||idx::text,'sha256'),'hex') order by q.ordinal;
$$;
revoke all on function public.competition_review(uuid) from public,anon;grant execute on function public.competition_review(uuid) to authenticated;
