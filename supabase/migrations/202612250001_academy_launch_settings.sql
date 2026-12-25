create table if not exists public.academy_launch_settings (
  singleton boolean primary key default true check (singleton),
  enabled_course_tiers text[] not null default array['start']::text[],
  subscriptions_enabled boolean not null default false,
  live_sessions_enabled boolean not null default false,
  support_telegram_url text not null default 'https://t.me/izdosh_operator',
  tier_benefits jsonb not null default '{
    "start": "Barcha mavjud video darslar va materiallar, Telegram orqali admin yordami.",
    "standard": "Start imkoniyatlari va reja asosidagi jonli darslar.",
    "pro": "Standart imkoniyatlari va individual mentor yordami."
  }'::jsonb,
  updated_at timestamptz not null default now(),
  constraint academy_launch_settings_tiers_valid check (
    enabled_course_tiers <@ array['start', 'standard', 'pro']::text[]
    and 'start' = any(enabled_course_tiers)
  )
);

alter table public.academy_launch_settings enable row level security;

insert into public.academy_launch_settings (singleton)
values (true)
on conflict (singleton) do nothing;
