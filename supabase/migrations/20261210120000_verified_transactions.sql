-- Arctis hardening: a transaction hash is only recorded after the server has looked it up onchain.
--
-- The upstream sample lets any signed-in wallet save any hash, which can create fake activity or
-- claim another user's hash first. Here the browser asks /api/verify-transaction to check the
-- hash against the chain. That route, holding the service key, writes a row below. The triggers
-- then refuse to record a hash that has no matching row. The table is invisible to browsers.

create table public.verified_transactions (
  chain public.chain not null,
  transaction_hash public.bytes32 not null,
  -- What the server checked: the sender of a wallet transaction, or null for a delivery, which
  -- Circle's forwarder may send.
  wallet public.address,
  kind text not null check (kind in ('setup', 'mint', 'burn', 'delivery')),
  verified_at timestamptz not null default now(),
  primary key (chain, transaction_hash)
);

alter table public.verified_transactions enable row level security;
-- No policies and no grants: only the service role, which bypasses RLS, reads or writes it.
revoke all on public.verified_transactions from anon, authenticated;

-- True when the hash was verified on that chain, and for a wallet kind, for the signed-in wallet.
create function private.is_verified(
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
      and (verified.wallet is null or verified.wallet = (select private.wallet_address()))
  )
$$;

revoke execute on function private.is_verified(public.chain, public.bytes32, text[]) from public, anon;
grant execute on function private.is_verified(public.chain, public.bytes32, text[]) to authenticated;

-- Setup steps: the hash of a new row, or a replacement after a revert, must be verified.
create function private.require_verified_setup_hash()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.transaction_hash is distinct from old.transaction_hash then
    if not private.is_verified(new.chain, new.transaction_hash, array['setup']) then
      raise exception 'Transaction % was not verified onchain for chain %', new.transaction_hash, new.chain
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger require_verified_setup_hash
  before insert or update of transaction_hash on public.setup_transactions
  for each row execute function private.require_verified_setup_hash();

-- Mints happen on Arc only.
create function private.require_verified_mint_hash()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.transaction_hash is distinct from old.transaction_hash then
    if not private.is_verified('arc-testnet', new.transaction_hash, array['mint']) then
      raise exception 'Transaction % was not verified onchain for a mint', new.transaction_hash
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger require_verified_mint_hash
  before insert or update of transaction_hash on public.issuer_mints
  for each row execute function private.require_verified_mint_hash();

-- Transfers: the burn is checked on the source chain, the delivery on the destination chain.
create function private.require_verified_transfer_hashes()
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
    and not private.is_verified(new.destination_chain, new.destination_transaction_hash, array['delivery']) then
    raise exception 'Delivery % was not verified onchain', new.destination_transaction_hash using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger require_verified_transfer_hashes
  before insert or update of source_transaction_hash, destination_transaction_hash on public.transfers
  for each row execute function private.require_verified_transfer_hashes();
