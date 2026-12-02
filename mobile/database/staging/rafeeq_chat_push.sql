-- Queue notifications without exposing recipient tokens or private chat content.
create table if not exists private.rafeeq_push_devices(
 token text primary key check(length(token) between 20 and 4096),
 user_id uuid not null references auth.users(id) on delete cascade,
 updated_at timestamptz not null default now()
);
alter table private.rafeeq_push_devices enable row level security;
revoke all on private.rafeeq_push_devices from public,anon,authenticated;
create index if not exists rafeeq_push_devices_user_idx on private.rafeeq_push_devices(user_id);
create table if not exists private.rafeeq_push_jobs(
 message_id uuid primary key references public.competition_messages(id) on delete cascade,
 created_at timestamptz not null default now(),
 claimed_at timestamptz,
 delivered_at timestamptz,
 attempts smallint not null default 0
);
alter table private.rafeeq_push_jobs enable row level security;
revoke all on private.rafeeq_push_jobs from public,anon,authenticated;
create or replace function public.rafeeq_register_push(device_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or device_token is null or length(device_token)>4096 or length(device_token)<20 or device_token !~ '^[A-Za-z0-9_:\-]+ then
  raise exception 'Invalid push registration' using errcode='42501';
 end if;
 insert into private.rafeeq_push_devices(token,user_id) values(device_token,auth.uid())
 on conflict(token) do update set user_id=excluded.user_id,updated_at=now();
end $$;
revoke all on function public.rafeeq_register_push(text) from public,anon;
grant execute on function public.rafeeq_register_push(text) to authenticated;
create or replace function public.rafeeq_unregister_push(device_token text) returns void
language sql security definer set search_path='' as $$
 delete from private.rafeeq_push_devices where token=device_token and user_id=auth.uid()
$$;
revoke all on function public.rafeeq_unregister_push(text) from public,anon;
grant execute on function public.rafeeq_unregister_push(text) to authenticated;
-- Enqueue on verified sender dispatch; no changes to the existing message INSERT path.
-- Only the server, after checking the caller identity, may claim a notification.
create or replace function public.rafeeq_claim_push(requested_message uuid,requesting_user uuid)
returns table(token text,room_id uuid,sender_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 if requesting_user is null or not exists(select 1 from public.competition_messages m join public.competition_players p on p.room_id=m.room_id and p.user_id=m.sender_id where m.id=requested_message and m.sender_id=requesting_user and m.created_at>now()-interval '15 minutes') then return;end if;
 insert into private.rafeeq_push_jobs(message_id) values(requested_message) on conflict do nothing;
 update private.rafeeq_push_jobs j set claimed_at=now(),attempts=j.attempts+1 where j.message_id=requested_message and j.delivered_at is null and j.attempts<3 and (j.claimed_at is null or j.claimed_at<now()-interval '1 minute');
 if not found then return;end if;
 return query select d.token,m.room_id,m.sender_id from public.competition_messages m join public.competition_players p on p.room_id=m.room_id and p.user_id<>m.sender_id join private.rafeeq_push_devices d on d.user_id=p.user_id where m.id=requested_message and d.updated_at>now()-interval '30 days' limit 20;
end $$;
revoke all on function public.rafeeq_claim_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rafeeq_claim_push(uuid,uuid) to service_role;
create or replace function public.rafeeq_finish_push(requested_message uuid) returns void
language sql security definer set search_path='' as $$
 update private.rafeeq_push_jobs set delivered_at=now() where message_id=requested_message and claimed_at is not null
$$;
revoke all on function public.rafeeq_finish_push(uuid) from public,anon,authenticated;
grant execute on function public.rafeeq_finish_push(uuid) to service_role;
 then
  raise exception 'Invalid push registration' using errcode='42501';
 end if;
 insert into private.rafeeq_push_devices(token,user_id) values(device_token,auth.uid())
 on conflict(token) do update set user_id=excluded.user_id,updated_at=now();
end $$;
revoke all on function public.rafeeq_register_push(text) from public,anon;
grant execute on function public.rafeeq_register_push(text) to authenticated;
create or replace function public.rafeeq_unregister_push(device_token text) returns void
language sql security definer set search_path='' as $$
 delete from private.rafeeq_push_devices where token=device_token and user_id=auth.uid()
$$;
revoke all on function public.rafeeq_unregister_push(text) from public,anon;
grant execute on function public.rafeeq_unregister_push(text) to authenticated;
create or replace function private.rafeeq_queue_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into private.rafeeq_push_jobs(message_id) values(new.id) on conflict do nothing;
 return new;
end $$;
revoke all on function private.rafeeq_queue_push() from public,anon,authenticated;
drop trigger if exists rafeeq_queue_push on public.competition_messages;
create trigger rafeeq_queue_push after insert on public.competition_messages for each row execute function private.rafeeq_queue_push();
-- Only the server, after checking the caller identity, may claim a notification.
create or replace function public.rafeeq_claim_push(requested_message uuid,requesting_user uuid)
returns table(token text,room_id uuid,sender_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 if requesting_user is null or not exists(select 1 from public.competition_messages m join public.competition_players p on p.room_id=m.room_id and p.user_id=m.sender_id where m.id=requested_message and m.sender_id=requesting_user and m.created_at>now()-interval '15 minutes') then return;end if;
 update private.rafeeq_push_jobs j set claimed_at=now(),attempts=j.attempts+1 where j.message_id=requested_message and j.delivered_at is null and j.attempts<3 and (j.claimed_at is null or j.claimed_at<now()-interval '1 minute');
 if not found then return;end if;
 return query select d.token,m.room_id,m.sender_id from public.competition_messages m join public.competition_players p on p.room_id=m.room_id and p.user_id<>m.sender_id join private.rafeeq_push_devices d on d.user_id=p.user_id where m.id=requested_message and d.updated_at>now()-interval '30 days' limit 20;
end $$;
revoke all on function public.rafeeq_claim_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rafeeq_claim_push(uuid,uuid) to service_role;
create or replace function public.rafeeq_finish_push(requested_message uuid) returns void
language sql security definer set search_path='' as $$
 update private.rafeeq_push_jobs set delivered_at=now() where message_id=requested_message and claimed_at is not null
$$;
revoke all on function public.rafeeq_finish_push(uuid) from public,anon,authenticated;
grant execute on function public.rafeeq_finish_push(uuid) to service_role;

create or replace function public.rafeeq_drop_invalid_push(device_token text) returns void
language sql security definer set search_path='' as $$
 delete from private.rafeeq_push_devices where token=device_token
$$;
revoke all on function public.rafeeq_drop_invalid_push(text) from public,anon,authenticated;
grant execute on function public.rafeeq_drop_invalid_push(text) to service_role;
