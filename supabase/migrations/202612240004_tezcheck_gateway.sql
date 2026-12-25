-- Add TezCheck as a unified checkout gateway while keeping Click/Payme
-- available for existing pending orders and temporary fallback.
alter table public.payments
  drop constraint if exists payments_provider_check;

alter table public.payments
  add constraint payments_provider_check
  check (provider in ('click', 'payme', 'tezcheck', 'manual'));

alter table public.payments
  add column if not exists provider_checkout_url text,
  add column if not exists access_granted_at timestamptz,
  add column if not exists access_grant_claimed_at timestamptz;
