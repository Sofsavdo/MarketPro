alter table public.profiles add column if not exists voice_call_consent boolean not null default false;
alter table public.profiles add column if not exists voice_call_consent_at timestamptz;
alter table public.profiles add column if not exists voice_call_opted_out_at timestamptz;

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (
    id, full_name, phone, address, referral_code, terms_accepted_at,
    voice_call_consent, voice_call_consent_at
  )
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.phone,
    new.raw_user_meta_data ->> 'address',
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
    (new.raw_user_meta_data ->> 'terms_accepted_at')::timestamptz,
    coalesce((new.raw_user_meta_data ->> 'voice_call_consent')::boolean, false),
    case when coalesce((new.raw_user_meta_data ->> 'voice_call_consent')::boolean, false)
      then now() else null end
  );
  return new;
end;
$$ language plpgsql security definer set search_path = public;
