create or replace function public.my_competition_history(page_size integer default 30, page_offset integer default 0)
returns table(room_id uuid,status text,created_at timestamptz,finished_at timestamptz,subject_ar text,subject_en text,difficulty text,max_questions smallint,my_score integer,opponent_score integer,opponent_name text,opponent_country text)
language sql stable security invoker set search_path=''
as $$
 select r.id,r.status::text,r.created_at,r.finished_at,s.name_ar,s.name_en,r.difficulty,r.max_questions,me.score,other.score,other.display_name,other.country_code
 from public.competition_players me
 join public.competition_rooms r on r.id=me.room_id
 left join public.subjects s on s.id=r.subject_id
 left join lateral (select c.score,c.display_name,c.country_code from public.competition_player_cards(r.id) c where c.user_id<>me.user_id limit 1) other on true
 where me.user_id=(select auth.uid()) and r.status in ('active','finished','cancelled')
 order by coalesce(r.finished_at,r.created_at) desc,r.id desc
 limit greatest(1,least(coalesce(page_size,30),100)) offset greatest(0,coalesce(page_offset,0))
$$;
revoke all on function public.my_competition_history(integer,integer) from public,anon;
grant execute on function public.my_competition_history(integer,integer) to authenticated;
