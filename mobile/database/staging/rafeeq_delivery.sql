-- Match the descending cursor used by rafeeq_chat_messages, including timestamp ties.
create index if not exists competition_messages_room_cursor_idx
  on public.competition_messages(room_id, created_at desc, id desc);
create table if not exists private.rafeeq_delivery (
  message_id uuid references public.competition_messages(id) on delete cascade,
  recipient uuid references auth.users(id) on delete cascade,
  received_at timestamptz not null default now(),
  primary key(message_id,recipient)
);
create index if not exists rafeeq_delivery_recipient_idx on private.rafeeq_delivery(recipient);
alter table private.rafeeq_delivery enable row level security;
revoke all on private.rafeeq_delivery from public,anon,authenticated;

-- Only the recipient can acknowledge a message. Only its sender can query that receipt.
create or replace function public.rafeeq_receipts(peer uuid, ids uuid[])
returns table(message_id uuid) language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null or peer is null or me=peer or cardinality(ids)>100 then return; end if;
  insert into private.rafeeq_delivery(message_id,recipient)
    select m.id,me from public.competition_messages m
    join public.competition_players p on p.room_id=m.room_id and p.user_id=me
    where m.id=any(ids) and m.sender_id=peer
    on conflict do nothing;
  return query select d.message_id from private.rafeeq_delivery d
    join public.competition_messages m on m.id=d.message_id
    where m.id=any(ids) and m.sender_id=me and d.recipient=peer;
end $$;
revoke execute on function public.rafeeq_receipts(uuid,uuid[]) from public,anon;
grant execute on function public.rafeeq_receipts(uuid,uuid[]) to authenticated;
