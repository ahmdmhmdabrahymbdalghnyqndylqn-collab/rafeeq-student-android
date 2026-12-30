create table private.rafeeq_generation_slots(scope_key text primary key,holder uuid not null,until_at timestamptz not null);
alter table private.rafeeq_generation_slots enable row level security;
revoke all on private.rafeeq_generation_slots from public,anon,authenticated;
create function public.rafeeq_generation_slot(scope_id text,room uuid,done boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' or length(scope_id)<>64 then raise exception 'Unauthorized' using errcode='42501'; end if;
 if done then
   delete from private.rafeeq_generation_slots where scope_key=scope_id and holder=room;
   return found;
 end if;
 insert into private.rafeeq_generation_slots as s(scope_key,holder,until_at)
 values(scope_id,room,now()+interval '50 seconds')
 on conflict(scope_key) do update set holder=excluded.holder,until_at=excluded.until_at where s.until_at<now();
 return found;
end $$;
revoke all on function public.rafeeq_generation_slot(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.rafeeq_generation_slot(text,uuid,boolean) to service_role;
