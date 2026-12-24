create table if not exists public.voice_sales_prospects (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  full_name text,
  voice_call_consent boolean not null default false,
  voice_call_consent_at timestamptz,
  voice_call_consent_source text,
  voice_call_opted_out_at timestamptz,
  lead_temperature text not null default 'cold' check (lead_temperature in ('cold', 'warm', 'hot')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint voice_sales_prospects_consent_evidence check (
    not voice_call_consent or (voice_call_consent_at is not null and nullif(trim(voice_call_consent_source), '') is not null)
  )
);

create index if not exists voice_sales_prospects_eligible_idx
  on public.voice_sales_prospects (created_at desc)
  where voice_call_consent = true and voice_call_opted_out_at is null;

alter table public.voice_sales_prospects enable row level security;

comment on table public.voice_sales_prospects is
  'Imported cold prospects with recorded evidence of prior opt-in for promotional calls and recording. Access only through service-role admin actions.';
