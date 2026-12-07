-- Staged SQL for review only. Do not execute on production before integration tests.
-- Device tokens are private, and only the server may read the dispatch queue.
begin;
create table if not exists public.rafeeq_android_push_devices (
  token text primary key check (length(token) between 20 and 4096),
  user_id uuid not null references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.rafeeq_android_push_devices enable row level security;
revoke all on public.rafeeq_android_push_devices from anon, authenticated;
grant select, insert, update, delete on public.rafeeq_android_push_devices to service_role;
create index if not exists rafeeq_push_devices_user_idx on public.rafeeq_android_push_devices(user_id);

create or replace function public.rafeeq_register_android_push(device_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid()) then
    raise exception 'Authentication and profile required' using errcode='42501';
  end if;
  if device_token is null or length(device_token) not between 20 and 4096 then
    raise exception 'Invalid device token' using errcode='22023';
  end if;
  insert into public.rafeeq_android_push_devices(token,user_id,updated_at)
  values(device_token,auth.uid(),pg_catalog.now())
  on conflict(token) do update set user_id=excluded.user_id, updated_at=excluded.updated_at;
end;
$$;
revoke all on function public.rafeeq_register_android_push(text) from public, anon;
grant execute on function public.rafeeq_register_android_push(text) to authenticated;

create table if not exists public.rafeeq_push_outbox (
  message_id uuid not null references public.competition_messages(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key(message_id,recipient_id)
);
alter table public.rafeeq_push_outbox enable row level security;
revoke all on public.rafeeq_push_outbox from anon,authenticated;
grant select, update, delete on public.rafeeq_push_outbox to service_role;
create index if not exists rafeeq_push_due_idx on public.rafeeq_push_outbox(next_attempt_at) where sent_at is null;

create or replace function private.rafeeq_queue_competition_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Never let a notification enqueue error prevent the actual chat message.
  begin
    insert into public.rafeeq_push_outbox(message_id,recipient_id)
    select new.id,p.user_id from public.competition_players p
    where p.room_id=new.room_id and p.user_id<>new.sender_id
    on conflict do nothing;
  exception when others then
    raise warning 'Rafeeq competition push enqueue failed (SQLSTATE %)', sqlstate;
  end;
  return new;
end;
$$;
revoke all on function private.rafeeq_queue_competition_push() from public,anon,authenticated;
drop trigger if exists rafeeq_competition_push_after_insert on public.competition_messages;
create trigger rafeeq_competition_push_after_insert after insert on public.competition_messages
for each row execute function private.rafeeq_queue_competition_push();
commit;
