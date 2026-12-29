create table public.rafeeq_tutor_memory(
 user_id uuid primary key references auth.users(id) on delete cascade,
 requests text[] not null default '{}',
 updated_at timestamptz not null default now(),
 constraint max_memory check(cardinality(requests)<=10)
);
alter table public.rafeeq_tutor_memory enable row level security;
revoke all on public.rafeeq_tutor_memory from public, anon, authenticated;
grant select,delete on public.rafeeq_tutor_memory to authenticated;
create policy own_memory_read on public.rafeeq_tutor_memory for select to authenticated using(user_id=(select auth.uid()));
create policy own_memory_delete on public.rafeeq_tutor_memory for delete to authenticated using(user_id=(select auth.uid()));
create function public.rafeeq_remember_study(request_text text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v text:=left(btrim(request_text),240);
begin
 if me is null or v is null or v='' then return; end if;
 insert into public.rafeeq_tutor_memory as m(user_id,requests) values(me,array[v])
 on conflict(user_id) do update set requests=(array_prepend(v,array_remove(m.requests,v)))[1:10],updated_at=now();
end $$;
revoke all on function public.rafeeq_remember_study(text) from public,anon;
grant execute on function public.rafeeq_remember_study(text) to authenticated;
