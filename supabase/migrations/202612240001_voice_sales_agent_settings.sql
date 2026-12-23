create table if not exists public.voice_sales_settings (
  id text primary key default 'default' check (id = 'default'),
  agent_id text,
  agent_name text,
  sales_guidance text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.voice_sales_settings enable row level security;
revoke all on public.voice_sales_settings from anon, authenticated;
grant all on public.voice_sales_settings to service_role;
