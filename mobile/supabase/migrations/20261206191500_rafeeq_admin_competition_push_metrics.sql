create or replace function public.rafeeq_admin_competition_push_metrics()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'devices_last_30d', (select count(*) from private.rafeeq_push_devices where updated_at > now() - interval '30 days'),
    'users_with_devices_last_30d', (select count(distinct user_id) from private.rafeeq_push_devices where updated_at > now() - interval '30 days'),
    'messages_last_24h', (select count(*) from private.rafeeq_push_jobs where created_at > now() - interval '24 hours'),
    'fcm_accepted_last_24h', (select count(*) from private.rafeeq_push_jobs where delivered_at > now() - interval '24 hours'),
    'awaiting_retry', (select count(*) from private.rafeeq_push_jobs where delivered_at is null and attempts > 0)
  );
end;
$function$;

revoke all on function public.rafeeq_admin_competition_push_metrics() from public, anon;
grant execute on function public.rafeeq_admin_competition_push_metrics() to authenticated;
