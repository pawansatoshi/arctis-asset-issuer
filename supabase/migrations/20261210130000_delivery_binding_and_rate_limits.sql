-- Arctis security, part 2.
--
-- 1. A delivery is recorded only when the server matched it to the one burn (or remote deploy)
--    that produced it: same CCTP message nonce, right source and destination, and the same wallet
--    that sent the origin transaction. One origin can have one delivery, and one message nonce can
--    be recorded once, so a delivery can't be replayed onto another transfer.
-- 2. A remote deployment's first step is sent on Arc, whatever network is being set up, so its
--    hash is checked on Arc. The earlier migration checked it on the network being set up.
-- 3. A persistent, per-key request counter for the verification route.

-- Part 1: delivery columns and rules ------------------------------------------------------------

alter table public.verified_transactions
  drop constraint verified_transactions_kind_check,
  add constraint verified_transactions_kind_check
    check (kind in ('setup', 'setup-delivery', 'mint', 'burn', 'delivery')),
  -- For deliveries: the transaction that sent the message, and the CCTP nonce that links the two.
  add column origin_chain public.chain,
  add column origin_transaction_hash public.bytes32,
  add column message_nonce public.bytes32,
  add constraint verified_transactions_delivery_binding
    check (
      (kind in ('setup-delivery', 'delivery')) =
      (origin_chain is not null and origin_transaction_hash is not null and message_nonce is not null)
    ),
  -- Every recorded transaction belongs to the wallet that is recording it.
  alter column wallet set not null;

-- One delivery per message, and one per origin transaction.
create unique index verified_transactions_message_nonce
  on public.verified_transactions (chain, message_nonce) where message_nonce is not null;
create unique index verified_transactions_origin
  on public.verified_transactions (origin_chain, origin_transaction_hash)
  where origin_transaction_hash is not null;

create or replace function private.is_verified(
  verified_chain public.chain,
  verified_hash public.bytes32,
  allowed_kinds text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.verified_transactions as verified
    where verified.chain = verified_chain
      and lower(verified.transaction_hash) = lower(verified_hash)
      and verified.kind = any (allowed_kinds)
      and verified.wallet = (select private.wallet_address())
  )
$$;

-- A delivery verified against exactly this origin transaction.
create function private.is_verified_delivery(
  delivery_chain public.chain,
  delivery_hash public.bytes32,
  delivery_kind text,
  from_origin_hash public.bytes32
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.verified_transactions as verified
    where verified.chain = delivery_chain
      and lower(verified.transaction_hash) = lower(delivery_hash)
      and verified.kind = delivery_kind
      and lower(verified.origin_transaction_hash) = lower(from_origin_hash)
      and verified.wallet = (select private.wallet_address())
  )
$$;

revoke execute on function private.is_verified_delivery(public.chain, public.bytes32, text, public.bytes32)
  from public, anon;
grant execute on function private.is_verified_delivery(public.chain, public.bytes32, text, public.bytes32)
  to authenticated;

-- Part 2: setup steps. Step 0 is always sent on Arc. Step 1, on another network, is the delivery of
-- that step 0 message, matched to it.
create or replace function private.require_verified_setup_hash()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  sent_hash public.bytes32;
begin
  if tg_op = 'INSERT' or new.transaction_hash is distinct from old.transaction_hash then
    if new.step = 0 then
      if not private.is_verified('arc-testnet', new.transaction_hash, array['setup']) then
        raise exception 'Transaction % was not verified onchain on Arc', new.transaction_hash using errcode = 'P0001';
      end if;
    else
      select sent.transaction_hash into sent_hash
      from public.setup_transactions as sent
      where sent.asset_id = new.asset_id and sent.chain = new.chain and sent.step = 0;
      if sent_hash is null
        or not private.is_verified_delivery(new.chain, new.transaction_hash, 'setup-delivery', sent_hash) then
        raise exception 'Delivery % does not match the deployment sent from Arc', new.transaction_hash
          using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Transfers: the burn on the source chain, and a delivery matched to that very burn.
create or replace function private.require_verified_transfer_hashes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.source_transaction_hash is not null
    and (tg_op = 'INSERT' or new.source_transaction_hash is distinct from old.source_transaction_hash)
    and not private.is_verified(new.source_chain, new.source_transaction_hash, array['burn']) then
    raise exception 'Burn % was not verified onchain', new.source_transaction_hash using errcode = 'P0001';
  end if;
  if new.destination_transaction_hash is not null
    and (tg_op = 'INSERT' or new.destination_transaction_hash is distinct from old.destination_transaction_hash)
    and (
      new.source_transaction_hash is null
      or not private.is_verified_delivery(
        new.destination_chain, new.destination_transaction_hash, 'delivery', new.source_transaction_hash
      )
    ) then
    raise exception 'Delivery % does not match burn %', new.destination_transaction_hash, new.source_transaction_hash
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Part 3: persistent rate limits ----------------------------------------------------------------

create table public.api_rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null,
  primary key (bucket, window_start)
);

alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from anon, authenticated;

-- Counts one request in a fixed window and says whether it is still within the limit. Called only
-- by the server, with the service key.
create function public.hit_rate_limit(p_bucket text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  counted integer;
begin
  insert into public.api_rate_limits as limits (bucket, window_start, hits)
  values (p_bucket, current_window, 1)
  on conflict (bucket, window_start) do update set hits = limits.hits + 1
  returning limits.hits into counted;
  -- Old windows are dropped now and then, so the table stays small without a scheduled job.
  if random() < 0.02 then
    delete from public.api_rate_limits where window_start < now() - interval '1 day';
  end if;
  return counted <= p_limit;
end;
$$;

revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
