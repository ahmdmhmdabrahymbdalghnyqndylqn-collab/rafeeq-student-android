do $migration$
declare
  current_definition text := pg_catalog.pg_get_functiondef('public.submit_competition_answer(uuid,uuid,smallint)'::regprocedure);
  crypto_schema name;
begin
  select n.nspname into strict crypto_schema from pg_catalog.pg_extension e join pg_catalog.pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
  execute replace(current_definition,'public.digest(',format('%I.digest(',crypto_schema));
end
$migration$;
