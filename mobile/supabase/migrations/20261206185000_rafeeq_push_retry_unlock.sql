create or replace function public.rafeeq_release_push(requested_message uuid)
returns void
language sql
security definer
set search_path to ''
as $function$
  update private.rafeeq_push_jobs
  set claimed_at = null
  where message_id = requested_message
    and delivered_at is null;
$function$;

revoke all on function public.rafeeq_release_push(uuid) from public, anon, authenticated;
grant execute on function public.rafeeq_release_push(uuid) to service_role;
