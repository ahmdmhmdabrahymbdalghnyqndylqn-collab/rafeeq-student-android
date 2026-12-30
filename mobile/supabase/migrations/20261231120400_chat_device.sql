alter table private.rafeeq_push_devices add column if not exists receipts_owner uuid;
create or replace function public.enable_receipts45(device text) returns void language sql security definer set search_path='' as $$
update private.rafeeq_push_devices set receipts_owner=auth.uid() where user_id=auth.uid() and token=device;
$$;
revoke all on function public.enable_receipts45(text) from public,anon;
grant execute on function public.enable_receipts45(text) to authenticated;
create or replace function public.receipt_devices45(mid uuid, sender uuid) returns table(device text) language sql security definer set search_path='' as $$
select d.token from public.competition_messages m join public.competition_players p on p.room_id=m.room_id and p.user_id<>sender join private.rafeeq_push_devices d on d.user_id=p.user_id and d.receipts_owner=p.user_id where m.id=mid and m.sender_id=sender and m.created_at>now()-interval '15 minutes' and d.updated_at>now()-interval '30 days' and exists(select 1 from private.rafeeq_push_jobs j where j.message_id=mid and j.attempts=1 and j.claimed_at>now()-interval '10 seconds') limit 20;
$$;
revoke all on function public.receipt_devices45(uuid,uuid) from public,anon,authenticated;
grant execute on function public.receipt_devices45(uuid,uuid) to service_role;
