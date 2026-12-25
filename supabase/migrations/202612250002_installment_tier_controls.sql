alter table public.academy_launch_settings
  add column if not exists installment_enabled_tiers text[] not null default '{}'::text[];

alter table public.academy_launch_settings
  drop constraint if exists academy_launch_settings_installment_tiers_valid;

alter table public.academy_launch_settings
  add constraint academy_launch_settings_installment_tiers_valid
  check (installment_enabled_tiers <@ array['standard', 'pro']::text[]);

