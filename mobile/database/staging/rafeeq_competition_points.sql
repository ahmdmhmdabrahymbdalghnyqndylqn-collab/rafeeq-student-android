-- Points derive from finalized two-player rounds; no client can write a points balance.
-- Proposed scoring: 25 points per win; 0 for a loss, draw or unfinished match.
create or replace function public.rafeeq_my_competition_points()
returns table(points bigint,wins bigint,losses bigint,draws bigint)
language sql stable security invoker set search_path='' as $$
 with results as (
   select me.score as mine,peer.score as theirs
   from public.competition_players me
   join public.competition_rooms r on r.id=me.room_id and r.status='finished'
   join lateral (
     select p.score from public.competition_players p
     where p.room_id=r.id and p.user_id<>me.user_id
     order by p.user_id limit 1
   ) peer on true
   where me.user_id=(select auth.uid()) and (select auth.uid()) is not null
 )
 select count(*) filter(where mine>theirs)*25,
        count(*) filter(where mine>theirs),
        count(*) filter(where mine<theirs),
        count(*) filter(where mine=theirs)
 from results
$$;
revoke all on function public.rafeeq_my_competition_points() from public,anon;
grant execute on function public.rafeeq_my_competition_points() to authenticated;
