-- Only the authenticated round service may read verified answers.
create table private.rafeeq_round_pool (
 scope_key text not null check(length(scope_key)=64),
 prompt_key text not null check(length(prompt_key)=64),
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 saved_at timestamptz not null default now(),
 primary key(scope_key,prompt_key)
);
alter table private.rafeeq_round_pool enable row level security;
revoke all on private.rafeeq_round_pool from public,anon,authenticated;
create index rafeeq_pool_fresh on private.rafeeq_round_pool(scope_key,saved_at desc);
create function public.rafeeq_round_pool(scope_id text, additions jsonb default '[]'::jsonb)
returns table(item jsonb) language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' or jsonb_array_length(additions)>40 then raise exception 'Unauthorized' using errcode='42501'; end if;
 if jsonb_array_length(additions)>0 then
  insert into private.rafeeq_round_pool(scope_key,prompt_key,payload)
  select scope_id,v->>'key',v->'question' from jsonb_array_elements(additions) as v
  on conflict(scope_key,prompt_key) do nothing;
  delete from private.rafeeq_round_pool where scope_key=scope_id and prompt_key in
    (select prompt_key from private.rafeeq_round_pool where scope_key=scope_id order by saved_at desc offset 200);
  return;
 end if;
 return query select p.payload from private.rafeeq_round_pool p where p.scope_key=scope_id and p.saved_at>now()-interval '7 days' order by p.saved_at desc limit 200;
end $$;
revoke all on function public.rafeeq_round_pool(text,jsonb) from public,anon,authenticated;
grant execute on function public.rafeeq_round_pool(text,jsonb) to service_role;
