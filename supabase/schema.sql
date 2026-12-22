-- Izdosh Academy — Supabase schema
-- Run in the Supabase SQL editor, or via `supabase db push`.

create extension if not exists "pgcrypto";

-- ============================================================
-- profiles — one row per auth.users, created via trigger below
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  address text,
  avatar_url text,
  role text not null default 'student' check (role in ('student', 'instructor', 'admin')),
  referral_code text unique,
  referred_by uuid references public.profiles (id) on delete set null,
  -- CRM pipeline for the downsell flow: a subscriber ("start" access) who
  -- gets offered a VIP course and either takes it or doesn't. Whether their
  -- subscription is expiring soon is time-sensitive, so it's computed live
  -- from subscriptions.current_period_end (see lib/lms/leads.ts) instead of
  -- stored here — nothing would keep a stored value in sync without a cron.
  lead_status text not null default 'new_lead'
    check (lead_status in ('new_lead', 'vip_offered', 'downsell_subscribed')),
  -- Highest referral-count reward tier already granted (see
  -- lib/lms/referral-actions.ts) — without this, a race between two
  -- friends' signups landing at once, or an admin correcting a fraudulent
  -- referral, can make the referral count skip straight past a threshold
  -- like 10, and the strict "count === 10" check would then never fire for
  -- that referrer. Tracking what's already been granted lets a late check
  -- catch up on any tier that was crossed but never rewarded.
  referral_reward_tier int not null default 0,
  -- Daily-activity streak (audit §6) — bumped by completeLesson
  -- (lib/lms/access.ts) whenever a student finishes a lesson: same day is a
  -- no-op, the very next day extends the streak, any later day resets it.
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_date date,
  -- Set from the registration form's required "I agree to the public offer
  -- and refund policy" checkbox (see components/auth/auth-form.tsx) — proof
  -- of consent to the terms, not just a UI gate that a request could skip.
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- The column above was added by editing this CREATE TABLE in place, which
-- only takes effect on a fresh database — it silently did NOT reach the
-- already-existing live `profiles` table (confirmed missing live: querying
-- it failed with "column does not exist", meaning handle_new_user() below
-- had been failing to record consent for every real signup). An explicit
-- `add column if not exists`, like payments/installment_leads already have
-- for the same field, is what actually applies to a table that already
-- exists — re-editing a `create table if not exists` block never does.
alter table public.profiles add column if not exists terms_accepted_at timestamptz;

-- RLS's `for update using (auth.uid() = id)` only restricts *which rows* the
-- authenticated role can touch, not *which columns* — without this, any
-- logged-in student could PATCH their own `role` to 'admin' (or rewrite
-- referral_code/referred_by/lead_status) directly through the PostgREST API,
-- bypassing the app's updateProfile server action entirely. Column-level
-- grants close that regardless of what RLS policies exist.
revoke update on public.profiles from authenticated;
grant update (full_name, phone, address, avatar_url) on public.profiles to authenticated;

-- Registration is phone + password only (no email): auth.users.phone is set
-- directly by supabase.auth.signUp({ phone, password }), so the trigger
-- copies it straight across instead of relying on request metadata.
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, phone, address, referral_code, terms_accepted_at)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.phone,
    new.raw_user_meta_data ->> 'address',
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
    (new.raw_user_meta_data ->> 'terms_accepted_at')::timestamptz
  );
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- courses / modules / lessons — 3-language content, ordered
--
-- Access is now Hybrid (see lib/lms/access.ts):
--   - Subscription (lib/pricing.ts) grants "start" access to every published
--     course: pre-recorded video lessons + community Q&A only, no live
--     classes, no mentor feedback.
--   - Buying a specific course (this `price`, one-time) grants "vip" access
--     to that course, for life: everything "start" has, plus its live
--     sessions and mentor feedback. Subscribing later never downgrades a
--     VIP course back to start, and an expired subscription never touches
--     a course bought outright.
-- There's no more per-tier course pricing (old price_start/standard/pro) —
-- one course, one price, one purchase unlocks everything about it.
-- ============================================================
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title_uz text not null,
  title_ru text not null,
  title_en text not null,
  description_uz text not null default '',
  description_ru text not null default '',
  description_en text not null default '',
  cover_url text,
  instructor_name text,
  instructor_avatar_url text,
  duration_months int not null default 1,
  -- Three lifetime, one-time-purchase tariffs per course (audit-driven
  -- redesign): Start = video lessons + materials + community + mentor
  -- answers questions in the group (no live classes). Standard = Start +
  -- live mentor class 2x/week. Pro = Start + live class 3x/week. A
  -- separate monthly *subscription* (lib/pricing.ts#SUBSCRIPTION_PRICE)
  -- grants Start-level access to every course at once but expires if not
  -- renewed — these three prices are for buying one course outright,
  -- forever. See enrollments.tier and live_sessions.required_tier.
  price_start int not null default 0,
  price_standard int not null default 0,
  price_pro int not null default 0,
  is_published boolean not null default false,
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

-- Migration for a database created before the 3-tariff redesign: add the
-- new columns, backfill them from the old single `price` (every tier
-- starts equal to the old price until the admin sets real per-tier
-- pricing), then drop it. Safe to re-run — the inner block only fires
-- once, while the old `price` column still exists.
alter table public.courses add column if not exists price_start int not null default 0;
alter table public.courses add column if not exists price_standard int not null default 0;
alter table public.courses add column if not exists price_pro int not null default 0;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'courses' and column_name = 'price'
  ) then
    update public.courses set price_start = price, price_standard = price, price_pro = price
      where price_start = 0 and price_standard = 0 and price_pro = 0;
    alter table public.courses drop column price;
  end if;
end $$;

-- One-time price correction to match the official Izdosh Academy business
-- plan (Aug 2026). Each update only fires while the row still holds the
-- earlier placeholder price for that slug, so it never overwrites prices an
-- admin has since edited in the admin panel. Safe to re-run.
update public.courses set price_start = 1490000, price_standard = 2490000, price_pro = 3490000
  where slug = 'uzum-market' and price_start = 3490000 and price_standard = 4890000 and price_pro = 6280000;
update public.courses set price_start = 3990000, price_standard = 5990000, price_pro = 7990000
  where slug = 'marketplace-business' and price_start = 7990000 and price_standard = 11190000 and price_pro = 14380000;
update public.courses set price_start = 790000, price_standard = 1490000, price_pro = 1990000
  where slug = 'china-sourcing' and price_start = 1990000 and price_standard = 2790000 and price_pro = 3580000;
update public.courses set price_start = 590000, price_standard = 950000, price_pro = 1390000
  where slug = 'landing-page' and price_start = 2000000 and price_standard = 2800000 and price_pro = 3600000;
update public.courses set price_start = 690000, price_standard = 1150000, price_pro = 1690000
  where slug = 'telegram-bot' and price_start = 2000000 and price_standard = 2800000 and price_pro = 3600000;
update public.courses set price_start = 1590000, price_standard = 2790000, price_pro = 4290000
  where slug = 'vibecoding' and price_start = 4290000 and price_standard = 6010000 and price_pro = 7720000;
update public.courses set price_start = 1990000, price_standard = 3290000, price_pro = 4990000
  where slug = 'startup-mvp' and price_start = 4990000 and price_standard = 6990000 and price_pro = 8980000;

create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title_uz text not null,
  title_ru text not null,
  title_en text not null,
  order_index int not null default 0
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  module_id uuid not null references public.modules (id) on delete cascade,
  title_uz text not null,
  title_ru text not null,
  title_en text not null,
  video_url text not null default '',
  -- Shown next to the lesson title in the curriculum list (course detail
  -- page) alongside the lock/unlock icon, so a student sees what each
  -- lesson covers before opening it — not just after.
  thumbnail_url text,
  content_uz text,
  content_ru text,
  content_en text,
  order_index int not null default 0,
  is_free_preview boolean not null default false
);

create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  question_uz text not null,
  question_ru text not null,
  question_en text not null,
  options_uz text[] not null,
  options_ru text[] not null,
  options_en text[] not null,
  correct_index int not null,
  order_index int not null default 0
);

-- Not every lesson is a video: a lesson can also (or instead) ship reading
-- material — a PDF slide deck, a PPTX presentation, a doc, or a plain link —
-- listed underneath the player as downloadable resources.
create table if not exists public.lesson_materials (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  title_uz text not null,
  title_ru text not null,
  title_en text not null,
  file_url text not null,
  file_type text not null default 'pdf' check (file_type in ('pdf', 'pptx', 'doc', 'image', 'link')),
  order_index int not null default 0
);

-- ============================================================
-- enrollments — one-time course purchase, always grants lifetime VIP
-- access to that one course (see the access-model note on `courses` above)
-- subscriptions — recurring, grants "start" access to every course
-- ============================================================
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  source text not null default 'purchase' check (source in ('purchase', 'downsell_credit')),
  -- Which of the three lifetime tariffs was bought — see the note on
  -- courses.price_start above. 'standard'/'pro' is what unlocks
  -- has_live_session_access; a downsell-credit grant (upgradeToVipWithCredit)
  -- always lands on 'pro', the closest match to the old single-tier VIP.
  tier text not null default 'start' check (tier in ('start', 'standard', 'pro')),
  created_at timestamptz not null default now(),
  unique (user_id, course_id)
);

-- Migration: enrollments created before the 3-tariff redesign only ever
-- meant the old single full-VIP purchase (live + mentor included), so they
-- backfill to 'pro' — the closest equivalent — not the 'start' default a
-- genuinely new Start-tariff purchase would get.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'tier'
  ) then
    alter table public.enrollments add column tier text not null default 'start'
      check (tier in ('start', 'standard', 'pro'));
    update public.enrollments set tier = 'pro';
  end if;
end $$;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'expired', 'canceled', 'trialing')),
  plan text not null check (plan in ('monthly', 'yearly')),
  current_period_end timestamptz not null,
  created_at timestamptz not null default now()
);

-- ============================================================
-- user_progress — sequential lesson completion tracking
-- ============================================================
create table if not exists public.user_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  completed boolean not null default false,
  quiz_passed boolean,
  completed_at timestamptz,
  unique (user_id, lesson_id)
);

-- ============================================================
-- installment_plans / installment_payments — "2 bo'lakka" / "3 bo'lakka"
-- payment plans (business plan §11.3, §9.7). The down payment (50% for a
-- 2-part plan, 40% for a 3-part plan) is paid immediately via Click/Payme
-- and grants course access right away; later installments are paid the
-- same way against their own scheduled row. If an installment's due_date
-- passes while it's still 'pending', getLessonAccess treats the course as
-- locked again until it's paid — see lib/lms/access.ts.
-- ============================================================
create table if not exists public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  total_amount int not null,
  -- Was (2, 3) — the self-serve 2/3-part checkout split that's since been
  -- retired in favor of the 12-month lead-to-operator flow (see
  -- convertInstallmentLead in admin-actions.ts). Widened rather than
  -- narrowed so an already-existing 2/3-part plan from before the retirement
  -- still satisfies the constraint.
  installments_count int not null check (installments_count between 2 and 12),
  created_at timestamptz not null default now()
);
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'installment_plans_installments_count_check'
  ) then
    alter table public.installment_plans drop constraint installment_plans_installments_count_check;
  end if;
  alter table public.installment_plans
    add constraint installment_plans_installments_count_check check (installments_count between 2 and 12);
end $$;

create table if not exists public.installment_payments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.installment_plans (id) on delete cascade,
  sequence_number int not null,
  amount int not null,
  due_date timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  paid_at timestamptz,
  unique (plan_id, sequence_number)
);

create index if not exists idx_installment_payments_plan on public.installment_payments (plan_id);

-- ============================================================
-- payments — Click / Payme transaction log + webhook target
-- ============================================================
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'manual' is the operator-triggered downsell credit (see
  -- upgradeToVipWithCredit in lib/lms/admin-actions.ts) — not a real
  -- Click/Payme transaction, so provider_transaction_id stays null for it.
  provider text not null check (provider in ('click', 'payme', 'manual')),
  provider_transaction_id text,
  amount int not null,
  -- For a downsell-credit payment: the subscription payment amount that was
  -- subtracted from the course price to produce `amount`. Zero for a normal
  -- Click/Payme purchase.
  discount_amount int not null default 0,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  course_id uuid references public.courses (id),
  -- Which tariff a course purchase was for — carried through to the
  -- enrollment grant-access.ts creates once this payment reaches 'paid'.
  -- Null for a subscription payment (subscriptions don't have tiers).
  tier text check (tier in ('start', 'standard', 'pro')),
  subscription_plan text check (subscription_plan in ('monthly', 'yearly')),
  installment_payment_id uuid references public.installment_payments (id),
  -- The promo code text applied at checkout, if any. `used_count` on
  -- promo_codes is only incremented once this payment actually reaches
  -- 'paid' (see the Click/Payme webhook handlers) — never at checkout time,
  -- so an abandoned or failed checkout doesn't burn a redemption.
  promo_code text,
  -- The Sofsavdo blogger-referral click token captured from `?ref=` at
  -- landing (see proxy.ts / lib/constants.ts#SOFSAVDO_REF_COOKIE), if the
  -- buyer arrived via a blogger's Sofsavdo link. Reported back to Sofsavdo's
  -- conversion webhook once this payment reaches 'paid' — see
  -- lib/payments/sofsavdo-integration.ts, called from grantAccessForPayment.
  referral_click_token text,
  created_at timestamptz not null default now()
);
alter table public.payments add column if not exists tier text check (tier in ('start', 'standard', 'pro'));
alter table public.payments add column if not exists referral_click_token text;

-- ============================================================
-- waitlist — email/phone capture for not-yet-published courses
-- ============================================================
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  email text not null,
  phone text,
  created_at timestamptz not null default now()
);

-- ============================================================
-- referrals — one row per successfully invited friend. Reward tiers
-- (10/50/100 referrals → 1/6/12 months of Premium) are applied in
-- lib/lms/referral-actions.ts#grantReferralRewards, mirroring the
-- "Targ'ibotchilar" program on comparable platforms.
-- ============================================================
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles (id) on delete cascade,
  referred_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (referred_id)
);

create index if not exists idx_referrals_referrer on public.referrals (referrer_id);

-- ============================================================
-- live_sessions — scheduled group classes (Google Meet). Joining requires
-- a 'standard' or 'pro' tariff purchase matching the session's
-- required_tier — a bare subscription ("start" access) never unlocks live
-- sessions, see has_live_session_access below.
-- session_questions — live Q&A thread attached to each session
-- ============================================================
create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  meet_url text not null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 60,
  -- Minimum tariff required to actually join (see has_live_session_access
  -- below) — 'standard' buyers see and can join Standard-tier sessions,
  -- 'pro' buyers see and can join both. The schedule itself (title, time)
  -- is visible to anyone with course access at any tier, including a bare
  -- subscription — only joining is gated, see can_view_live_session.
  required_tier text not null default 'standard' check (required_tier in ('standard', 'pro')),
  created_at timestamptz not null default now()
);
alter table public.live_sessions add column if not exists required_tier text not null default 'standard'
  check (required_tier in ('standard', 'pro'));

create table if not exists public.session_questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null,
  answer text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_live_sessions_course on public.live_sessions (course_id, scheduled_at);
create index if not exists idx_session_questions_session on public.session_questions (session_id, created_at);

-- ============================================================
-- operator_call_logs — CRM notes: every time a sales operator calls a lead
-- (whether they've bought anything yet or not), they log what was said
-- here. Admin-only — students never see notes about themselves, so there's
-- no student-facing RLS policy; all reads/writes go through the service
-- role from the admin panel (lib/lms/admin-actions.ts).
-- ============================================================
create table if not exists public.operator_call_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  note text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_call_logs_user on public.operator_call_logs (user_id, created_at);

alter table public.operator_call_logs enable row level security;

create index if not exists idx_lessons_course on public.lessons (course_id, order_index);
create index if not exists idx_modules_course on public.modules (course_id, order_index);
create index if not exists idx_lesson_materials_lesson on public.lesson_materials (lesson_id, order_index);
create index if not exists idx_progress_user_course on public.user_progress (user_id, course_id);
create index if not exists idx_enrollments_user on public.enrollments (user_id);

-- Postgres doesn't auto-index foreign key columns (only primary keys get
-- that), and this exact filter — active subscription for a user, not yet
-- expired — is what has_course_access/getLessonAccess run on nearly every
-- page load (any lesson, the dashboard, /live, every purchase check). Without
-- this it's a sequential scan of the whole subscriptions table on every
-- single request once there's real traffic.
create index if not exists idx_subscriptions_user_status
  on public.subscriptions (user_id, status, current_period_end);
create index if not exists idx_quiz_questions_lesson on public.quiz_questions (lesson_id);
create index if not exists idx_payments_user on public.payments (user_id, created_at);
create index if not exists idx_installment_plans_user_course
  on public.installment_plans (user_id, course_id);

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_materials enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.enrollments enable row level security;
alter table public.subscriptions enable row level security;
alter table public.user_progress enable row level security;
alter table public.payments enable row level security;
alter table public.referrals enable row level security;
alter table public.installment_plans enable row level security;
alter table public.installment_payments enable row level security;

drop policy if exists "Users see their own referrals" on public.referrals;
create policy "Users see their own referrals" on public.referrals
  for select using (auth.uid() = referrer_id);

drop policy if exists "Users see their own installment plans" on public.installment_plans;
create policy "Users see their own installment plans" on public.installment_plans
  for select using (auth.uid() = user_id);
drop policy if exists "Users see their own installment payments" on public.installment_payments;
create policy "Users see their own installment payments" on public.installment_payments
  for select using (
    exists (
      select 1 from public.installment_plans p
      where p.id = plan_id and p.user_id = auth.uid()
    )
  );

drop policy if exists "Profiles are self-readable" on public.profiles;
create policy "Profiles are self-readable" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "Profiles are self-updatable" on public.profiles;
create policy "Profiles are self-updatable" on public.profiles
  for update using (auth.uid() = id);

-- Course metadata (title, price, is_published) has no sensitive data, so it's
-- readable regardless of publish state — unpublished rows power the "coming
-- soon" catalog cards and waitlist pages. Modules/lessons/quiz content stay
-- gated to published courses, since that's the actual curriculum.
drop policy if exists "Course metadata is public" on public.courses;
create policy "Course metadata is public" on public.courses
  for select using (true);
drop policy if exists "Modules of published courses are public" on public.modules;
create policy "Modules of published courses are public" on public.modules
  for select using (exists (select 1 from public.courses c where c.id = course_id and c.is_published));
drop policy if exists "Lesson metadata is public, video/content gated in app layer" on public.lessons;
create policy "Lesson metadata is public, video/content gated in app layer" on public.lessons
  for select using (exists (select 1 from public.courses c where c.id = course_id and c.is_published));

-- Quiz *answers* (correct_index) are only fetchable by someone who actually
-- has access to the course — this used to be `using (true)`, which meant
-- anyone holding the public anon key could read every quiz's correct
-- answers directly from Postgrest, regardless of purchase state.
create or replace function public.has_course_access(p_course_id uuid)
returns boolean as $$
begin
  if exists (
    select 1 from public.subscriptions s
    where s.user_id = auth.uid() and s.status = 'active' and s.current_period_end > now()
  ) then
    return true;
  end if;

  return exists (
    select 1 from public.enrollments e
    where e.user_id = auth.uid() and e.course_id = p_course_id
  );
end;
$$ language plpgsql security definer set search_path = public;

-- A student can only review a course after finishing every one of its
-- lessons — see course_reviews' insert policy below. Returns false for a
-- course with zero lessons rather than vacuously true, since "completed"
-- should never be satisfiable for a course nobody could actually finish.
create or replace function public.has_completed_course(p_course_id uuid)
returns boolean as $$
declare
  v_total int;
  v_completed int;
begin
  select count(*) into v_total from public.lessons where course_id = p_course_id;
  if v_total = 0 then
    return false;
  end if;

  select count(*) into v_completed
  from public.user_progress up
  join public.lessons l on l.id = up.lesson_id
  where l.course_id = p_course_id and up.user_id = auth.uid() and up.completed = true;

  return v_completed >= v_total;
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.has_quiz_access(p_lesson_id uuid)
returns boolean as $$
declare
  v_course_id uuid;
  v_is_free_preview boolean;
begin
  select course_id, is_free_preview into v_course_id, v_is_free_preview
  from public.lessons where id = p_lesson_id;

  if v_course_id is null then
    return false;
  end if;

  return v_is_free_preview or public.has_course_access(v_course_id);
end;
$$ language plpgsql security definer set search_path = public;

drop policy if exists "Quiz answers require course access" on public.quiz_questions;
create policy "Quiz answers require course access" on public.quiz_questions
  for select using (public.has_quiz_access(lesson_id));

drop policy if exists "Lesson materials require course access" on public.lesson_materials;
create policy "Lesson materials require course access" on public.lesson_materials
  for select using (public.has_quiz_access(lesson_id));

drop policy if exists "Users see their own enrollments" on public.enrollments;
create policy "Users see their own enrollments" on public.enrollments
  for select using (auth.uid() = user_id);
drop policy if exists "Users see their own subscriptions" on public.subscriptions;
create policy "Users see their own subscriptions" on public.subscriptions
  for select using (auth.uid() = user_id);
drop policy if exists "Users see their own progress" on public.user_progress;
create policy "Users see their own progress" on public.user_progress
  for select using (auth.uid() = user_id);
drop policy if exists "Users can upsert their own progress" on public.user_progress;
create policy "Users can upsert their own progress" on public.user_progress
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own progress" on public.user_progress;
create policy "Users can update their own progress" on public.user_progress
  for update using (auth.uid() = user_id);
drop policy if exists "Users see their own payments" on public.payments;
create policy "Users see their own payments" on public.payments
  for select using (auth.uid() = user_id);

alter table public.waitlist enable row level security;
drop policy if exists "Anyone can join the waitlist" on public.waitlist;
create policy "Anyone can join the waitlist" on public.waitlist
  for insert with check (true);

-- ============================================================
-- Live session access — split in two, deliberately:
--   - can_view_live_session: the schedule (title, day/time) is visible to
--     anyone with course access at ANY tier, including a bare subscription
--     — so a subscriber can see live classes happen and what they're
--     missing, same as the curriculum shows locked lessons rather than
--     hiding them.
--   - has_live_session_access: actually JOINING requires an enrollment
--     ('standard' or 'pro' tariff) whose tier meets the session's
--     required_tier — a subscription never satisfies this, regardless of
--     tier, since a subscription only ever grants 'start'. 'pro' satisfies
--     a 'standard'-required session too (it's the higher tier).
-- ============================================================
create or replace function public.can_view_live_session(p_session_id uuid)
returns boolean as $$
declare
  v_course_id uuid;
begin
  select course_id into v_course_id
  from public.live_sessions where id = p_session_id;

  if v_course_id is null then
    return false;
  end if;

  return public.has_course_access(v_course_id);
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.has_live_session_access(p_session_id uuid)
returns boolean as $$
declare
  v_course_id uuid;
  v_required_tier text;
  v_enrollment_tier text;
begin
  select course_id, required_tier into v_course_id, v_required_tier
  from public.live_sessions where id = p_session_id;

  if v_course_id is null then
    return false;
  end if;

  select tier into v_enrollment_tier
  from public.enrollments
  where user_id = auth.uid() and course_id = v_course_id;

  if v_enrollment_tier is null or v_enrollment_tier = 'start' then
    return false;
  end if;

  if v_required_tier = 'standard' then
    return v_enrollment_tier in ('standard', 'pro');
  end if;

  return v_enrollment_tier = 'pro';
end;
$$ language plpgsql security definer set search_path = public;

alter table public.live_sessions enable row level security;
alter table public.session_questions enable row level security;

drop policy if exists "Users can view sessions they have access to" on public.live_sessions;
create policy "Users can view sessions they have access to" on public.live_sessions
  for select using (public.can_view_live_session(id));

drop policy if exists "Users can view questions for accessible sessions" on public.session_questions;
create policy "Users can view questions for accessible sessions" on public.session_questions
  for select using (public.has_live_session_access(session_id));
drop policy if exists "Users can post questions on accessible sessions" on public.session_questions;
create policy "Users can post questions on accessible sessions" on public.session_questions
  for insert with check (auth.uid() = user_id and public.has_live_session_access(session_id));

-- Required for the live Q&A board (components/live/session-qa.tsx) to receive
-- new questions and instructor answers via supabase-js .channel(...).on("postgres_changes", ...)
-- without the student having to refresh the page. `alter publication ... add
-- table` has no `if not exists` form, so re-running this file against a
-- database that already has it would fail — guarded the same way the
-- policies above are.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'session_questions'
  ) then
    alter publication supabase_realtime add table public.session_questions;
  end if;
end $$;

-- ============================================================
-- course_reviews — public star rating + comment, one per (course, user),
-- only from someone who actually finished the course (audit §3: "eng katta
-- bo'shliq" — social proof is the single cheapest trust/conversion lever
-- the catalog was missing). Moderated: a submitted review starts 'pending'
-- and only becomes publicly visible once an admin approves it — see
-- app/[locale]/admin/reviews and lib/lms/admin-actions.ts.
-- ============================================================
create table if not exists public.course_reviews (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  unique (course_id, user_id)
);
alter table public.course_reviews add column if not exists status text not null default 'pending';
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'course_reviews_status_check'
  ) then
    alter table public.course_reviews
      add constraint course_reviews_status_check check (status in ('pending', 'approved'));
  end if;
end $$;

create index if not exists idx_course_reviews_course on public.course_reviews (course_id, created_at desc);

alter table public.course_reviews enable row level security;

-- Publicly visible once approved; a reviewer can also always see their own
-- (still-pending) review, so submitting one doesn't look like it vanished.
drop policy if exists "Course reviews are public" on public.course_reviews;
drop policy if exists "Approved reviews are public, own review always visible" on public.course_reviews;
create policy "Approved reviews are public, own review always visible" on public.course_reviews
  for select using (status = 'approved' or auth.uid() = user_id);
drop policy if exists "Only course-access holders can review" on public.course_reviews;
drop policy if exists "Only students who finished the course can review" on public.course_reviews;
create policy "Only students who finished the course can review" on public.course_reviews
  for insert with check (auth.uid() = user_id and public.has_completed_course(course_id));
-- `with check` pins status = 'pending' on any student-initiated update — a
-- student re-editing their rating/comment can never smuggle 'approved'
-- through this policy; only the admin actions below (service-role client,
-- bypasses RLS entirely) can actually publish a review.
drop policy if exists "Users can update their own review" on public.course_reviews;
create policy "Users can update their own review" on public.course_reviews
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id and status = 'pending');

-- ============================================================
-- lesson_comments — a discussion thread under each lesson, separate from
-- the live-session Q&A: for asking about the actual lesson content, on your
-- own time, not just during a scheduled class.
-- ============================================================
create table if not exists public.lesson_comments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  comment text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_lesson_comments_lesson on public.lesson_comments (lesson_id, created_at);

alter table public.lesson_comments enable row level security;

drop policy if exists "Lesson comments require course access" on public.lesson_comments;
create policy "Lesson comments require course access" on public.lesson_comments
  for select using (public.has_quiz_access(lesson_id));
drop policy if exists "Users can post comments if they have access" on public.lesson_comments;
create policy "Users can post comments if they have access" on public.lesson_comments
  for insert with check (auth.uid() = user_id and public.has_quiz_access(lesson_id));

-- ============================================================
-- certificates — issued once a student's user_progress shows every lesson
-- in the course completed (checked in lib/lms/certificate.ts). The row is
-- just a stable record (id doubles as the verification code) — the actual
-- PDF is generated on demand from it, never stored as a file.
-- ============================================================
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  issued_at timestamptz not null default now(),
  unique (course_id, user_id)
);

alter table public.certificates enable row level security;

drop policy if exists "Users see their own certificates" on public.certificates;
create policy "Users see their own certificates" on public.certificates
  for select using (auth.uid() = user_id);

-- ============================================================
-- promo_codes — admin-issued discount codes (audit §5), applied in
-- lib/payments/resolve-amount.ts. No student-facing RLS policy: a code's
-- discount is only ever validated server-side with the service-role
-- client, so a browsable "which codes exist" table is never exposed.
-- ============================================================
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_percent int not null check (discount_percent between 1 and 100),
  max_uses int,
  used_count int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.promo_codes enable row level security;

create index if not exists idx_certificates_user on public.certificates (user_id);

-- ============================================================
-- installment_leads — a student who chose "muddatli to'lov" (12-month
-- installment) at checkout instead of paying Click/Payme/Atmos in full.
-- No payment happens here — this just queues them for an operator to call
-- and formalize the deal (nasiya) by phone, same shape as the CRM
-- lead_status flow on `profiles`. `monthly_amount`/`total_amount` are
-- captured server-side at submit time (course price × 1.43 ÷ 12) so the
-- number an operator sees can't drift from what the student was actually
-- shown, even if the course price changes later.
-- ============================================================
create table if not exists public.installment_leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  -- Which tariff the displayed monthly/total amount was computed from —
  -- the operator formalizes access to this tier once the deal is done.
  tier text not null default 'pro' check (tier in ('start', 'standard', 'pro')),
  monthly_amount int not null,
  total_amount int not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'converted', 'declined')),
  created_at timestamptz not null default now()
);
alter table public.installment_leads add column if not exists tier text not null default 'pro'
  check (tier in ('start', 'standard', 'pro'));

create index if not exists idx_installment_leads_status
  on public.installment_leads (status, created_at desc);

alter table public.installment_leads enable row level security;

drop policy if exists "Users can create their own installment lead" on public.installment_leads;
create policy "Users can create their own installment lead" on public.installment_leads
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users see their own installment leads" on public.installment_leads;
create policy "Users see their own installment leads" on public.installment_leads
  for select using (auth.uid() = user_id);

-- Writes to courses/modules/lessons/quiz_questions/enrollments/subscriptions/payments/
-- installment_plans/installment_payments/live_sessions, instructor answers on
-- session_questions, and all admin reads (including unpublished courses and the
-- waitlist) are performed server-side with the service-role key (admin client),
-- bypassing RLS — see lib/supabase/server.ts#createAdminClient, app/[locale]/admin/*,
-- and app/api/payments/*.

-- ============================================================
-- Storage — course cover images and lesson thumbnails, uploaded from the
-- admin panel (lib/supabase/storage.ts) instead of pasting an external URL.
-- Both buckets are public-read (covers/thumbnails aren't sensitive — they're
-- shown on the public catalog) but writes only ever happen through the
-- service-role admin client, so no INSERT/UPDATE/DELETE policy is needed;
-- the SELECT policy below just lets the anon/authenticated roles read them
-- back via the public bucket URL.
-- ============================================================
insert into storage.buckets (id, name, public)
values ('course-covers', 'course-covers', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('lesson-thumbnails', 'lesson-thumbnails', true)
on conflict (id) do nothing;

drop policy if exists "Course covers are publicly readable" on storage.objects;
create policy "Course covers are publicly readable" on storage.objects
  for select using (bucket_id = 'course-covers');

drop policy if exists "Lesson thumbnails are publicly readable" on storage.objects;
create policy "Lesson thumbnails are publicly readable" on storage.objects
  for select using (bucket_id = 'lesson-thumbnails');

-- ============================================================
-- Landing page CMS — lets an admin edit every home-page block's
-- copy (and, for list-shaped blocks — features/testimonials/faq —
-- add/remove/reorder items) without a code change. `content` is a
-- per-locale JSON blob whose shape depends on `key`: hero/
-- courses_carousel/pricing_teaser/guarantee are flat {field: string}
-- objects; features/testimonials/faq are {title, items: [...]} —
-- see lib/landing.ts for the typed reader and
-- lib/lms/landing-actions.ts for the admin writer. An item's index
-- must stay aligned across all 3 locales (item 2 in uz, ru, and en
-- is the same person's testimonial / same FAQ question, just
-- translated) — the add/remove/reorder actions enforce that by
-- always operating on all 3 locales' arrays together.
-- Seeded once from the previous hardcoded messages/*.json copy so
-- the home page's content is unchanged on first deploy; re-running
-- this file afterwards never overwrites an admin's edits (ON
-- CONFLICT DO NOTHING), same convention as this file's other seeds.
-- ============================================================
create table if not exists public.landing_blocks (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  is_visible boolean not null default true,
  order_index int not null default 0,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.landing_blocks enable row level security;

drop policy if exists "Landing blocks are public" on public.landing_blocks;
create policy "Landing blocks are public" on public.landing_blocks
  for select using (true);

insert into public.landing_blocks (key, order_index, content) values
  ('hero', 0, '{"uz": {"eyebrow": "O''zbekistondagi amaliy raqamli ko''nikmalar akademiyasi", "title": "Amaliy kasblarni o''rganing", "subtitle": "Marketplace savdosi va AI yordamida mahsulot yaratish bo''yicha real ekspert tajribasiga asoslangan kurslar. Nazariya emas — harakat va natija.", "ctaPrimary": "Kurslarni ko''rish", "ctaSecondary": "Obuna narxlari", "stat1Value": "500 mln so''m", "stat1Label": "Founder oylik aylanma tajribasi", "stat2Value": "7+", "stat2Label": "Yo''nalish", "stat3Value": "3 yil", "stat3Label": "Marketplace amaliy tajriba"}, "ru": {"eyebrow": "Академия практических цифровых навыков в Узбекистане", "title": "Осваивайте востребованные профессии", "subtitle": "Курсы по продажам на маркетплейсах и созданию продуктов с помощью AI, основанные на реальном экспертном опыте. Не теория — действие и результат.", "ctaPrimary": "Смотреть курсы", "ctaSecondary": "Цены на подписку", "stat1Value": "500 млн сум", "stat1Label": "Опыт основателя по месячному обороту", "stat2Value": "7+", "stat2Label": "Направлений", "stat3Value": "3 года", "stat3Label": "Практического опыта на маркетплейсах"}, "en": {"eyebrow": "Uzbekistan''s academy for practical digital skills", "title": "Learn in-demand skills", "subtitle": "Courses on marketplace selling and AI-powered product building, based on real expert experience. Not theory — action and results.", "ctaPrimary": "Browse courses", "ctaSecondary": "See subscription pricing", "stat1Value": "500M sum", "stat1Label": "Founder''s monthly turnover experience", "stat2Value": "7+", "stat2Label": "Tracks", "stat3Value": "3 years", "stat3Label": "Hands-on marketplace experience"}}'::jsonb),
  ('features', 1, '{"uz": {"title": "Nega Izdosh Academy", "items": [{"title": "Real ekspert tajribasi", "desc": "Nazariyotchi emas — 3 yillik marketplace va 1+ yillik AI-development amaliy tajribaga ega mentor."}, {"title": "Ketma-ket ochiladigan dars tizimi", "desc": "Har bir mavzu avvalgisini tugatib, testdan o''tgach ochiladi — chalg''imasdan, tizimli o''rganasiz."}, {"title": "Kafolat siyosati", "desc": "Birinchi 2 ta darsdan keyin yoqmasa — pulingizni 100% qaytarib beramiz."}, {"title": "3 tilda ta''lim", "desc": "O''zbek, rus va ingliz tillarida — qulay tilda o''rganing."}]}, "ru": {"title": "Почему Izdosh Academy", "items": [{"title": "Реальный экспертный опыт", "desc": "Не теоретик — ментор с 3-летним опытом на маркетплейсах и 1+ годом практики AI-разработки."}, {"title": "Последовательное открытие уроков", "desc": "Каждая тема открывается после завершения предыдущей и прохождения теста — системное обучение без отвлечений."}, {"title": "Политика гарантии", "desc": "Если после первых 2 уроков не понравится — вернём 100% денег."}, {"title": "Обучение на 3 языках", "desc": "Узбекский, русский и английский — учитесь на удобном языке."}]}, "en": {"title": "Why Izdosh Academy", "items": [{"title": "Real expert experience", "desc": "Not a theorist — a mentor with 3 years of marketplace selling and 1+ year of hands-on AI development."}, {"title": "Sequential lesson unlocking", "desc": "Each topic unlocks after you finish the previous one and pass its quiz — focused, structured learning."}, {"title": "Guarantee policy", "desc": "Don''t like it after the first 2 lessons? Get a 100% refund, no questions asked."}, {"title": "Taught in 3 languages", "desc": "Uzbek, Russian, and English — learn in the language you''re most comfortable with."}]}}'::jsonb),
  ('courses_carousel', 2, '{"uz": {"title": "Eng zamonaviy kasblar", "subtitle": "Bugungi bozorda eng talab qilinadigan ko''nikmalar"}, "ru": {"title": "Самые современные профессии", "subtitle": "Самые востребованные навыки на сегодняшнем рынке"}, "en": {"title": "The most in-demand skills", "subtitle": "The most sought-after skills in today''s market"}}'::jsonb),
  ('testimonials', 3, '{"uz": {"title": "Bitiruvchilar", "subtitle": "Ular yo''nalishni tugatib, ishga tushirdi", "items": [{"quote": "Uzum Market yo''nalishini tugatib, birinchi oyda 8 mln so''m aylanma qildim. Mentor har bir topshiriqni real vaqtda tekshirdi.", "name": "Nodira Musayeva", "role": "Uzum Market, bitiruvchi"}, {"quote": "China Sourcing kursidan keyin o''zim mustaqil yetkazib beruvchi topib, marjani 2 barobar oshirdim. 12 oyga bo''lib to''langani juda qulay bo''ldi.", "name": "Bekzod Tursunov", "role": "China Sourcing, bitiruvchi"}, {"quote": "AI yo''nalishida birinchi ilovamni ishga tushirdim. Mijoz uchun bot va sayt endi men uchun oddiy ish.", "name": "Dilnoza Karimova", "role": "AI-development, bitiruvchi"}]}, "ru": {"title": "Выпускники", "subtitle": "Они завершили направление и запустили дело", "items": [{"quote": "Завершив направление Uzum Market, за первый месяц сделал оборот в 8 млн сумов. Ментор проверял каждое задание в реальном времени.", "name": "Нодира Мусаева", "role": "Uzum Market, выпускница"}, {"quote": "После курса China Sourcing сам нашёл поставщика и увеличил маржу в 2 раза. Рассрочка на 12 месяцев была очень удобной.", "name": "Бекзод Турсунов", "role": "China Sourcing, выпускник"}, {"quote": "В AI-направлении запустил своё первое приложение. Бот и сайт для клиента теперь для меня обычная работа.", "name": "Дилноза Каримова", "role": "AI-development, выпускница"}]}, "en": {"title": "Graduates", "subtitle": "They finished the track and launched a business", "items": [{"quote": "After finishing Uzum Market, I made 8M so''m in turnover in the first month. The mentor reviewed every assignment in real time.", "name": "Nodira Musayeva", "role": "Uzum Market graduate"}, {"quote": "After China Sourcing I found my own supplier and doubled my margin. Splitting the price over 12 months made it easy to start.", "name": "Bekzod Tursunov", "role": "China Sourcing graduate"}, {"quote": "In the AI track I shipped my first real product. Building a bot or a site for a client is now routine work for me.", "name": "Dilnoza Karimova", "role": "AI-development graduate"}]}}'::jsonb),
  ('pricing_teaser', 4, '{"uz": {"title": "Alohida kurs yoki to''liq obuna", "subtitle": "Bitta yo''nalishni chuqur o''rganing yoki obuna orqali barcha kurslarga kirish huquqini oling", "cta": "Narxlarni ko''rish"}, "ru": {"title": "Отдельный курс или полная подписка", "subtitle": "Глубоко изучите одно направление или получите доступ ко всем курсам по подписке", "cta": "Смотреть цены"}, "en": {"title": "A single course or a full subscription", "subtitle": "Go deep on one track, or unlock every course with a subscription", "cta": "See pricing"}}'::jsonb),
  ('guarantee', 5, '{"uz": {"title": "Risk sizda emas, bizda", "desc": "Birinchi 2 ta live darsdan keyin yoqmasa — savolsiz, 100% pul qaytarish. Agar barcha topshiriqlarni bajarsangiz-u, natija bo''lmasa — pulingizni to''liq qaytaramiz."}, "ru": {"title": "Риск не на вас, а на нас", "desc": "Если после первых 2 живых уроков не понравится — вернём 100% денег без вопросов. Если выполните все задания, но не получите результат — вернём деньги полностью."}, "en": {"title": "The risk is ours, not yours", "desc": "Don''t like it after the first 2 live lessons? 100% refund, no questions asked. Complete every assignment and still see no result? We''ll refund you in full."}}'::jsonb),
  ('faq', 6, '{"uz": {"title": "Ko''p so''raladigan savollar", "items": [{"q": "Kursni sotib olish uchun ro''yxatdan o''tishim shartmi?", "a": "Ha. Kursni xarid qilish va darslarni boshlash uchun avval bepul akkaunt yaratishingiz kerak."}, {"q": "Darslarni tartibsiz o''tsa bo''ladimi?", "a": "Yo''q. Har bir mavzu avvalgi mavzuni tugatib, oraliq testdan o''tgandan so''ng ochiladi — bu chuqur va tizimli o''zlashtirishni ta''minlaydi."}, {"q": "Obuna va alohida kurs narxi orasidagi farq nima?", "a": "Alohida kurs — faqat bitta yo''nalishga kirish huquqi beradi. Obuna esa barcha kurslarga bir vaqtning o''zida kirish imkonini beradi va uzoq muddatda ancha tejamli."}, {"q": "To''lovni qanday amalga oshiraman?", "a": "Click va Payme orqali onlayn to''lov qilishingiz mumkin. To''lov tasdiqlangach, kurs darhol ochiladi."}, {"q": "Video darslarni qayerda ko''raman?", "a": "Barcha video darslar to''g''ridan-to''g''ri saytimizda, ichki pleer orqali ko''rsatiladi."}]}, "ru": {"title": "Часто задаваемые вопросы", "items": [{"q": "Нужно ли регистрироваться для покупки курса?", "a": "Да. Для покупки курса и начала обучения сначала нужно создать бесплатный аккаунт."}, {"q": "Можно ли проходить уроки в произвольном порядке?", "a": "Нет. Каждая тема открывается только после завершения предыдущей темы и прохождения промежуточного теста — это обеспечивает глубокое и системное усвоение."}, {"q": "В чём разница между подпиской и отдельным курсом?", "a": "Отдельный курс даёт доступ только к одному направлению. Подписка даёт доступ ко всем курсам одновременно и намного выгоднее в долгосрочной перспективе."}, {"q": "Как оплатить?", "a": "Вы можете оплатить онлайн через Click или Payme. После подтверждения оплаты курс открывается сразу."}, {"q": "Где я буду смотреть видеоуроки?", "a": "Все видеоуроки показываются прямо на нашем сайте через встроенный плеер."}]}, "en": {"title": "Frequently asked questions", "items": [{"q": "Do I need to sign up before buying a course?", "a": "Yes. You need a free account before you can purchase a course and start learning."}, {"q": "Can I take the lessons out of order?", "a": "No. Each topic unlocks only after you complete the previous topic and pass its quiz — this ensures deep, systematic learning."}, {"q": "What''s the difference between a subscription and buying a single course?", "a": "A single course gives access to just that one track. A subscription gives access to every course at once, and is far more cost-effective long-term."}, {"q": "How do I pay?", "a": "You can pay online via Click or Payme. The course unlocks immediately once payment is confirmed."}, {"q": "Where do I watch the video lessons?", "a": "All video lessons play directly on our site through the built-in player."}]}}'::jsonb)
on conflict (key) do nothing;

-- ============================================================
-- Bunny.net Stream video hosting for lessons
-- Replaces the old YouTube-link `video_url` field: YouTube's embed is slow
-- to bootstrap and its own UI surfaces "related videos" that let a student
-- navigate off the course entirely. `video_url` is left in place (unused)
-- rather than dropped, so this stays a purely additive migration.
-- ============================================================
alter table public.lessons add column if not exists bunny_video_id text;

-- ============================================================
-- Landing image gallery — a new "gallery" landing_blocks entry (list-shaped,
-- same admin-resizable pattern as testimonials/faq) plus a hero background
-- image, both uploaded via a public "landing-images" bucket. Same
-- public-read / service-role-write pattern as course-covers above.
-- ============================================================
insert into storage.buckets (id, name, public)
values ('landing-images', 'landing-images', true)
on conflict (id) do nothing;

drop policy if exists "Landing images are publicly readable" on storage.objects;
create policy "Landing images are publicly readable" on storage.objects
  for select using (bucket_id = 'landing-images');

insert into public.landing_blocks (key, order_index, content) values
  ('gallery', 7, '{"uz": {"title": "Jarayondan lavhalar", "subtitle": "O''quv jarayoni va bitiruvchilar hayotidan", "items": []}, "ru": {"title": "Кадры из процесса", "subtitle": "Из учебного процесса и жизни выпускников", "items": []}, "en": {"title": "Behind the scenes", "subtitle": "From the learning process and our graduates'' lives", "items": []}}'::jsonb)
on conflict (key) do nothing;

-- ============================================================
-- Refund-policy correction — the old "first 2 lessons, no questions
-- asked" cooling-off promise (in the `features` and `guarantee` landing
-- blocks' seed content above, and in messages/*.json) contradicted the
-- actual policy: purchased courses are non-refundable by default, with a
-- refund only if every mentor-assigned task was completed and there's
-- still no result, and installment/nasiya purchases are never refundable
-- under any circumstance. Unlike every other landing_blocks seed above
-- (which uses `on conflict do nothing` so re-running this file never
-- overwrites an admin's edits), these three UPDATEs deliberately
-- overwrite the `features`/`guarantee`/`faq` blocks' existing content —
-- a one-time content correction, not an ordinary re-seed.
-- ============================================================
update public.landing_blocks
set content = '{"uz": {"title": "Nega Izdosh Academy", "items": [{"title": "Real ekspert tajribasi", "desc": "Nazariyotchi emas — 3 yillik marketplace va 1+ yillik AI-development amaliy tajribaga ega mentor."}, {"title": "Ketma-ket ochiladigan dars tizimi", "desc": "Har bir mavzu avvalgisini tugatib, testdan o''tgach ochiladi — chalg''imasdan, tizimli o''rganasiz."}, {"title": "Kafolat siyosati", "desc": "Barcha amaliy topshiriqlarni bajarib, natijaga erisha olmasangiz — pulingizni qaytaramiz. Standart holatda sotib olingan kurslar uchun to''lov qaytarilmaydi."}, {"title": "3 tilda ta''lim", "desc": "O''zbek, rus va ingliz tillarida — qulay tilda o''rganing."}]}, "ru": {"title": "Почему Izdosh Academy", "items": [{"title": "Реальный экспертный опыт", "desc": "Не теоретик — ментор с 3-летним опытом на маркетплейсах и 1+ годом практики AI-разработки."}, {"title": "Последовательное открытие уроков", "desc": "Каждая тема открывается после завершения предыдущей и прохождения теста — системное обучение без отвлечений."}, {"title": "Политика гарантии", "desc": "Если выполните все практические задания, но не получите результат — вернём деньги. По умолчанию оплата за приобретённые курсы не возвращается."}, {"title": "Обучение на 3 языках", "desc": "Узбекский, русский и английский — учитесь на удобном языке."}]}, "en": {"title": "Why Izdosh Academy", "items": [{"title": "Real expert experience", "desc": "Not a theorist — a mentor with 3 years of marketplace selling and 1+ year of hands-on AI development."}, {"title": "Sequential lesson unlocking", "desc": "Each topic unlocks after you finish the previous one and pass its quiz — focused, structured learning."}, {"title": "Guarantee policy", "desc": "Complete every practical assignment and still see no result? We''ll refund you. Purchased courses are non-refundable by default."}, {"title": "Taught in 3 languages", "desc": "Uzbek, Russian, and English — learn in the language you''re most comfortable with."}]}}'::jsonb
where key = 'features';

update public.landing_blocks
set content = '{"uz": {"title": "Halol va shaffof shartlar", "desc": "Standart holatda sotib olingan kurslar uchun to''lov qaytarilmaydi. Agar mentor bergan barcha amaliy topshiriqlarni to''liq bajargan bo''lsangiz-u, natijaga erisha olmasangiz — pulingizni qaytaramiz. Topshiriqlar bajarilmagan holatda kompaniya javobgar bo''lmaydi. Muddatli to''lov (nasiya) asosida sotib olingan kurslar uchun to''lov hech qanday holatda qaytarilmaydi."}, "ru": {"title": "Честные и прозрачные условия", "desc": "По умолчанию оплата за приобретённые курсы не возвращается. Если вы полностью выполнили все практические задания от ментора, но не достигли результата — мы вернём деньги. Если задания не выполнены, компания не несёт ответственности. За курсы, купленные в рассрочку, оплата не возвращается ни при каких условиях."}, "en": {"title": "Fair, transparent terms", "desc": "By default, payment for a purchased course is non-refundable. If you fully complete every practical assignment the mentor gives and still don''t achieve results, we''ll refund you. If the assignments aren''t completed, the company isn''t at fault. Courses purchased on an installment plan are never refundable, under any circumstance."}}'::jsonb
where key = 'guarantee';

update public.landing_blocks
set content = '{"uz": {"title": "Ko''p so''raladigan savollar", "items": [{"q": "Kursni sotib olish uchun ro''yxatdan o''tishim shartmi?", "a": "Ha. Kursni xarid qilish va darslarni boshlash uchun avval bepul akkaunt yaratishingiz kerak."}, {"q": "Darslarni tartibsiz o''tsa bo''ladimi?", "a": "Yo''q. Har bir mavzu avvalgi mavzuni tugatib, oraliq testdan o''tgandan so''ng ochiladi — bu chuqur va tizimli o''zlashtirishni ta''minlaydi."}, {"q": "Obuna va alohida kurs narxi orasidagi farq nima?", "a": "Alohida kurs — faqat bitta yo''nalishga kirish huquqi beradi. Obuna esa barcha kurslarga bir vaqtning o''zida kirish imkonini beradi va uzoq muddatda ancha tejamli."}, {"q": "To''lovni qanday amalga oshiraman?", "a": "Click va Payme orqali onlayn to''lov qilishingiz mumkin. To''lov tasdiqlangach, kurs darhol ochiladi."}, {"q": "Video darslarni qayerda ko''raman?", "a": "Barcha video darslar to''g''ridan-to''g''ri saytimizda, ichki pleer orqali ko''rsatiladi."}, {"q": "Sotib olgan kursimni qaytarish mumkinmi?", "a": "Standart holatda yo''q. Agar mentor bergan barcha amaliy topshiriqlarni to''liq bajargan bo''lsangiz-u, natijaga erisha olmasangiz, pulingizni qaytaramiz — topshiriqlar bajarilmagan holatda kompaniya javobgar bo''lmaydi. Muddatli to''lov (nasiya) asosida sotib olingan kurslar uchun to''lov hech qanday holatda qaytarilmaydi. To''liq shartlar \"Qaytarish siyosati\" hujjatida keltirilgan."}]}, "ru": {"title": "Часто задаваемые вопросы", "items": [{"q": "Нужно ли регистрироваться для покупки курса?", "a": "Да. Для покупки курса и начала обучения сначала нужно создать бесплатный аккаунт."}, {"q": "Можно ли проходить уроки в произвольном порядке?", "a": "Нет. Каждая тема открывается только после завершения предыдущей темы и прохождения промежуточного теста — это обеспечивает глубокое и системное усвоение."}, {"q": "В чём разница между подпиской и отдельным курсом?", "a": "Отдельный курс даёт доступ только к одному направлению. Подписка даёт доступ ко всем курсам одновременно и намного выгоднее в долгосрочной перспективе."}, {"q": "Как оплатить?", "a": "Вы можете оплатить онлайн через Click или Payme. После подтверждения оплаты курс открывается сразу."}, {"q": "Где я буду смотреть видеоуроки?", "a": "Все видеоуроки показываются прямо на нашем сайте через встроенный плеер."}, {"q": "Можно ли вернуть деньги за купленный курс?", "a": "По умолчанию нет. Если вы полностью выполнили все практические задания от ментора, но не достигли результата, мы вернём деньги — если задания не выполнены, компания не несёт ответственности. За курсы, купленные в рассрочку, оплата не возвращается ни при каких условиях. Полные условия — в документе «Политика возврата»."}]}, "en": {"title": "Frequently asked questions", "items": [{"q": "Do I need to sign up before buying a course?", "a": "Yes. You need a free account before you can purchase a course and start learning."}, {"q": "Can I take the lessons out of order?", "a": "No. Each topic unlocks only after you complete the previous topic and pass its quiz — this ensures deep, systematic learning."}, {"q": "What''s the difference between a subscription and buying a single course?", "a": "A single course gives access to just that one track. A subscription gives access to every course at once, and is far more cost-effective long-term."}, {"q": "How do I pay?", "a": "You can pay online via Click or Payme. The course unlocks immediately once payment is confirmed."}, {"q": "Where do I watch the video lessons?", "a": "All video lessons play directly on our site through the built-in player."}, {"q": "Can I get a refund for a course I bought?", "a": "Not by default. If you fully complete every practical assignment the mentor gives and still don''t achieve results, we''ll refund you — if the assignments aren''t completed, the company isn''t at fault. Courses bought on an installment plan are never refundable, under any circumstance. Full terms are in the Refund Policy."}]}}'::jsonb
where key = 'faq';

-- ============================================================
-- Explicit consent tracking — a required checkbox at registration and
-- again before any purchase (see auth-form.tsx, purchase-buttons.tsx,
-- subscribe-buttons.tsx) records *when* a student agreed to the public
-- offer + refund policy, not just that the UI happened to gate a button.
-- ============================================================
alter table public.payments add column if not exists terms_accepted_at timestamptz;
alter table public.installment_leads add column if not exists terms_accepted_at timestamptz;

-- A short, sequential reference shown to the buyer (Click's checkout page,
-- receipts) instead of the payment's full UUID — see buildClickCheckoutUrl
-- and the Click webhook, which now look up/display order_number rather
-- than the raw id.
alter table public.payments add column if not exists order_number bigserial unique;

-- Registration no longer asks for a postal address (nobody mails anything
-- to a student) — replaced with the signup request's IP, recorded
-- server-side (see app/api/auth/record-signup-ip/route.ts) in case of a
-- future fraud/abuse need to identify an account.
alter table public.profiles add column if not exists signup_ip text;

-- An installment lead can now come from a logged-out visitor (see
-- submitInstallmentLead) — requiring full registration just to say "I'm
-- interested in installments" was friction on a request that isn't a
-- purchase yet. guest_name/guest_phone hold their info until an account
-- with a matching phone exists (see admin/installments/page.tsx).
alter table public.installment_leads alter column user_id drop not null;
alter table public.installment_leads add column if not exists guest_name text;
alter table public.installment_leads add column if not exists guest_phone text;

-- ============================================================
-- AI Marketing Department — admin-only assistant that generates content
-- ideas, scripts, competitor analysis and manages tasks for @amaliy.biznes
-- and @izdosh.academy. Every table here is RLS-enabled with NO policies —
-- same convention as landing_blocks/promo_codes: all reads/writes happen
-- server-side via the service-role admin client, gated by the existing
-- `profiles.role = 'admin'` check in app/[locale]/admin/*, never through
-- the anon/authenticated Supabase role. See lib/ai-department/*.
-- ============================================================

-- Single-row brand memory: G'ayratjon's bio, positioning, voice rules, and
-- both brands' content pillars — assembled into the AI's system prompt at
-- request time instead of being hardcoded, so editing it needs no deploy.
create table if not exists public.ai_brand_memory (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique,
  person jsonb not null default '{}'::jsonb,
  brand_amaliy_biznes jsonb not null default '{}'::jsonb,
  brand_izdosh jsonb not null default '{}'::jsonb,
  voice_rules jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.ai_brand_memory enable row level security;

-- Product/course facts the AI must quote verbatim (tariffs, prices,
-- subscription/installment terms) — kept separate from ai_brand_memory so a
-- price correction doesn't require touching narrative brand content.
create table if not exists public.ai_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active', 'upcoming')),
  tariffs jsonb not null default '[]'::jsonb,
  notes text,
  updated_at timestamptz not null default now()
);
alter table public.ai_products enable row level security;

create table if not exists public.ai_competitors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  platform text,
  handle_or_url text,
  positioning text,
  created_at timestamptz not null default now()
);
alter table public.ai_competitors enable row level security;

-- Research notes on a competitor — source_url/retrieved_at let the admin
-- (and the AI) tell a current fact from a stale one, per the spec's
-- fact-checking requirement.
create table if not exists public.ai_competitor_notes (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references public.ai_competitors(id) on delete cascade,
  summary text not null,
  source_url text,
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.ai_competitor_notes enable row level security;

create table if not exists public.ai_content_ideas (
  id uuid primary key default gen_random_uuid(),
  brand text not null check (brand in ('amaliy_biznes', 'izdosh_academy')),
  pillar text,
  format text,
  hook text,
  title text not null,
  body text,
  status text not null default 'idea'
    check (status in ('idea', 'draft', 'review', 'approved', 'published')),
  scheduled_for date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_content_ideas enable row level security;

-- Full Reel/caption script for a content idea — separate table since one
-- idea can go through several script drafts before approval.
create table if not exists public.ai_scripts (
  id uuid primary key default gen_random_uuid(),
  content_idea_id uuid not null references public.ai_content_ideas(id) on delete cascade,
  script text not null,
  caption text,
  cta text,
  created_at timestamptz not null default now()
);
alter table public.ai_scripts enable row level security;

create table if not exists public.ai_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  brand text check (brand in ('amaliy_biznes', 'izdosh_academy')),
  status text not null default 'backlog'
    check (status in ('backlog', 'planned', 'in_progress', 'review', 'approved', 'published')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  deadline date,
  related_content_idea_id uuid references public.ai_content_ideas(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_tasks enable row level security;

-- One row per chat thread; messages is the full Anthropic message array
-- (role/content), replayed as conversation history on each turn.
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  title text,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_conversations enable row level security;

-- Written incrementally as each delegated specialist finishes inside a
-- turn (before the turn as a whole has completed), so that if the request
-- dies mid-fan-out the specialists' completed work is not silently lost —
-- cleared back to '[]' once the turn finishes normally and its results are
-- folded into `messages`.
alter table public.ai_conversations
  add column if not exists live_specialist_runs jsonb not null default '[]'::jsonb;

-- A turn (orchestrator + its specialist fan-out) can genuinely take minutes
-- — real web-search-backed research across several specialists, each up to
-- 6 tool-use iterations. Running that inside a single synchronous HTTP
-- request means the browser (or an intermediate proxy) gives up long before
-- the work finishes. `processing` lets the request return immediately after
-- persisting the user's message and kicking off the turn in the background;
-- the client polls the conversation and shows live progress until it flips
-- back to false.
alter table public.ai_conversations
  add column if not exists processing boolean not null default false;

-- Weekly/monthly report snapshots, generated on request from a chat
-- command (see spec §48-49) rather than a cron job in this MVP.
create table if not exists public.ai_reports (
  id uuid primary key default gen_random_uuid(),
  period text not null check (period in ('weekly', 'monthly')),
  period_start date not null,
  period_end date not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.ai_reports enable row level security;

-- Content score (spec §39: VALUE/HOOK/RETENTION/SHAREABILITY/SAVEABILITY/
-- BRAND_FIT/ORIGINALITY/CONVERSION, 1-10 each) — the AI sets these when it
-- saves a content idea, so a low-scoring idea is visibly flagged for
-- rework in the admin UI instead of silently blending into the list.
alter table public.ai_content_ideas add column if not exists score_value smallint;
alter table public.ai_content_ideas add column if not exists score_hook smallint;
alter table public.ai_content_ideas add column if not exists score_retention smallint;
alter table public.ai_content_ideas add column if not exists score_shareability smallint;
alter table public.ai_content_ideas add column if not exists score_saveability smallint;
alter table public.ai_content_ideas add column if not exists score_brand_fit smallint;
alter table public.ai_content_ideas add column if not exists score_originality smallint;
alter table public.ai_content_ideas add column if not exists score_conversion smallint;

-- Objection library (spec §32) — a reusable playbook of how to answer a
-- buyer's pushback, so the AI (and G'ayratjon himself) don't reinvent the
-- same DM/comment reply every time. Seeded once below with the 12
-- objections named in the spec; the AI can add more via save_objection_response.
create table if not exists public.ai_objections (
  id uuid primary key default gen_random_uuid(),
  objection_text text not null unique,
  empathetic_response text not null,
  clarification text,
  value_explanation text,
  suggested_offer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_objections enable row level security;

-- ============================================================
-- Multi-agent architecture (spec §36) — the AI Department is not one
-- generic chat persona but a roster of specialist "employees" plus a
-- CEO/Orchestrator that delegates to them and synthesizes their work.
-- Personas live here (not hardcoded) so they're editable from
-- /admin/ai-department/agents the same way brand memory is — see
-- lib/ai-department/orchestrator.ts.
-- ============================================================
create table if not exists public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  role_title text not null,
  system_prompt text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_agents enable row level security;

-- Ownership/traceability: which specialist produced each row, so the
-- admin UI can show "SMM Strategist tomonidan" instead of an anonymous
-- "AI" byline, and so the orchestrator's delegation is auditable.
alter table public.ai_content_ideas add column if not exists agent_key text;
alter table public.ai_scripts add column if not exists agent_key text;
alter table public.ai_scripts add column if not exists direction_notes text;
alter table public.ai_tasks add column if not exists agent_key text;
alter table public.ai_competitor_notes add column if not exists agent_key text;
alter table public.ai_reports add column if not exists agent_key text;
alter table public.ai_objections add column if not exists agent_key text;

-- One production row per content idea (script + caption + cta +
-- direction_notes), filled in incrementally by different specialists
-- (scriptwriter/copywriter/director) via upsert on content_idea_id,
-- instead of one row per idea per specialist.
alter table public.ai_scripts alter column script drop not null;
alter table public.ai_scripts add constraint ai_scripts_content_idea_id_key unique (content_idea_id);

-- ============================================================
-- Production-readiness audit (security + performance hardening)
-- ============================================================

-- handle_new_user() and rls_auto_enable() are trigger/event-trigger
-- functions — Postgres refuses to invoke either one directly outside its
-- trigger context, so this changes nothing about how they actually run,
-- but Supabase's linter flags them as unnecessarily reachable via
-- PostgREST RPC (they're granted to PUBLIC, which anon/authenticated
-- inherit, by default on function creation).
revoke execute on function public.handle_new_user() from public;
revoke execute on function public.rls_auto_enable() from public;

-- RLS policies calling auth.uid() directly get it re-evaluated once per
-- row; wrapping it as (select auth.uid()) lets Postgres cache it once per
-- query (InitPlan) instead — same access semantics, better performance at
-- scale. Flagged by Supabase's advisor on every policy below.
alter policy "Users see their own certificates" on public.certificates
  using ((select auth.uid()) = user_id);
alter policy "Approved reviews are public, own review always visible" on public.course_reviews
  using ((status = 'approved'::text) OR ((select auth.uid()) = user_id));
alter policy "Only students who finished the course can review" on public.course_reviews
  with check (((select auth.uid()) = user_id) AND has_completed_course(course_id));
alter policy "Users can update their own review" on public.course_reviews
  using ((select auth.uid()) = user_id)
  with check (((select auth.uid()) = user_id) AND (status = 'pending'::text));
alter policy "Users see their own enrollments" on public.enrollments
  using ((select auth.uid()) = user_id);
alter policy "Users can create their own installment lead" on public.installment_leads
  with check ((select auth.uid()) = user_id);
alter policy "Users see their own installment leads" on public.installment_leads
  using ((select auth.uid()) = user_id);
alter policy "Users see their own installment payments" on public.installment_payments
  using (exists (
    select 1 from installment_plans p
    where p.id = installment_payments.plan_id and p.user_id = (select auth.uid())
  ));
alter policy "Users see their own installment plans" on public.installment_plans
  using ((select auth.uid()) = user_id);
alter policy "Users can post comments if they have access" on public.lesson_comments
  with check (((select auth.uid()) = user_id) AND has_quiz_access(lesson_id));
alter policy "Users see their own payments" on public.payments
  using ((select auth.uid()) = user_id);
alter policy "Profiles are self-readable" on public.profiles
  using ((select auth.uid()) = id);
alter policy "Profiles are self-updatable" on public.profiles
  using ((select auth.uid()) = id);
alter policy "Users see their own referrals" on public.referrals
  using ((select auth.uid()) = referrer_id);
alter policy "Users can post questions on accessible sessions" on public.session_questions
  with check (((select auth.uid()) = user_id) AND has_live_session_access(session_id));
alter policy "Users see their own subscriptions" on public.subscriptions
  using ((select auth.uid()) = user_id);
alter policy "Users can update their own progress" on public.user_progress
  using ((select auth.uid()) = user_id);
alter policy "Users can upsert their own progress" on public.user_progress
  with check ((select auth.uid()) = user_id);
alter policy "Users see their own progress" on public.user_progress
  using ((select auth.uid()) = user_id);

-- Every ai_agents/ai_brand_memory/ai_competitor_notes/ai_competitors/
-- ai_content_ideas/ai_conversations/ai_objections/ai_products/ai_reports/
-- ai_scripts/ai_tasks/operator_call_logs/promo_codes table has RLS enabled
-- with zero policies, by design — every read/write to these goes through
-- lib/*/*-actions.ts's createAdminClient() (service role, bypasses RLS),
-- never a browser-side anon/authenticated client, so "enabled, no policy"
-- correctly means "admin-only, deny everyone else" rather than a gap.
-- Confirmed via grep before relying on this: no client-side Supabase call
-- touches any of them. Left as-is; noted here since Supabase's advisor
-- flags it and a future reader shouldn't have to re-derive this.

-- NOTE — Supabase Auth "leaked password protection" (HaveIBeenPwned check)
-- is off. That's an Auth setting, not schema — enable it from the Supabase
-- dashboard (Authentication → Providers → Password), not from this file.

-- ============================================================
-- Discipline/accountability agent — one row per calendar day holding
-- G'ayratjonning o'sha kunga rejalashtirgan vazifalari (tasks, each
-- {text, done}) plus his own end-of-day reflection. The agent upserts on
-- plan_date both when setting a fresh plan (morning) and when logging a
-- check-in (evening) — same row, so "bugungi reja" and "bugungi hisobot"
-- are always the same record instead of drifting apart.
-- ============================================================
create table if not exists public.ai_daily_plans (
  id uuid primary key default gen_random_uuid(),
  plan_date date not null unique,
  focus text,
  tasks jsonb not null default '[]'::jsonb,
  reflection text,
  agent_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_daily_plans enable row level security;
-- Admin-only, same "enabled, zero policies" pattern as every other
-- ai_* table above — all access goes through createAdminClient().

-- Direct 1:1 chat with a single specialist (not routed through the
-- orchestrator's delegation) — null means the existing orchestrator chat,
-- set means every turn in this conversation goes straight to that
-- specialist's own continuous tool-use loop (see runDirectAgentChat).
alter table public.ai_conversations
  add column if not exists agent_key text references public.ai_agents(key) on delete set null;

-- Which chat_id is allowed to talk to the bot as G'ayratjon — claimed once
-- via /start <TELEGRAM_SETUP_CODE> in the webhook handler. Single row in
-- practice (single-founder tool); a new claim replaces the old one.
create table if not exists public.ai_telegram_settings (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null,
  linked_at timestamptz not null default now()
);
alter table public.ai_telegram_settings enable row level security;

-- Distinguishes the one shared Telegram conversation thread from web admin
-- threads, so the webhook can find-or-create "the" Telegram conversation
-- without colliding with conversations started in the web UI.
alter table public.ai_conversations
  add column if not exists channel text not null default 'web' check (channel in ('web', 'telegram'));

-- ============================================================
-- Weekly agent "meeting" — a scheduled (pg_cron), not chat-triggered, run
-- where every specialist contributes its own take (grounded in
-- get_business_snapshot) and the orchestrator synthesizes one combined
-- report. contributions holds each specialist's raw text for drill-down;
-- summary is the orchestrator's synthesis (also mirrored into ai_reports
-- via generate_report so it shows up in the existing reports view).
-- ============================================================
create table if not exists public.ai_meetings (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,
  contributions jsonb not null default '[]'::jsonb,
  summary text,
  created_at timestamptz not null default now()
);
alter table public.ai_meetings enable row level security;

-- ============================================================
-- AI call center — an AI voice agent (ElevenLabs Agents) that phones new
-- leads within minutes, qualifies them, sends a checkout link, and hands
-- hot leads to a human operator. Everything is scoped by organization_id so
-- the same module can later serve other companies (B2B) without a schema
-- change; Izdosh Academy is simply the first organization (seeded below).
-- All reads/writes go through the service-role client (admin panel, API
-- routes), so RLS is enabled with no policies.
--
-- Uzbekistan rules that shaped this (in force since 2026-11-01): no
-- advertising calls 18:00–09:00, prior consent required, opt-out honoured.
-- Hence call_window_* defaults, consent_at being required before a lead can
-- be queued, and the 'do_not_call' status that nothing ever re-queues.
-- ============================================================
create table if not exists public.cc_organizations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  -- Master switch. Nothing is ever dialled while this is false.
  is_enabled boolean not null default false,
  -- When true, a newly added lead with consent is queued automatically;
  -- when false, an admin presses "Qo'ng'iroq qilish" per lead.
  auto_call_new_leads boolean not null default false,
  call_window_start smallint not null default 9 check (call_window_start between 0 and 23),
  call_window_end smallint not null default 18 check (call_window_end between 1 and 24),
  max_concurrent_calls smallint not null default 5 check (max_concurrent_calls between 1 and 100),
  max_attempts smallint not null default 3 check (max_attempts between 1 and 10),
  retry_after_minutes int not null default 120,
  elevenlabs_agent_id text,
  -- ElevenLabs id of the imported phone number (SIP trunk or Twilio).
  elevenlabs_phone_number_id text,
  telephony_provider text not null default 'sip_trunk' check (telephony_provider in ('sip_trunk', 'twilio')),
  -- Shared key a lead form / ad integration sends as x-cc-key to
  -- POST /api/call-center/leads. Rotated from the admin panel.
  intake_key text unique default encode(gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.cc_organizations enable row level security;

insert into public.cc_organizations (slug, name)
values ('izdosh', 'Izdosh Academy')
on conflict (slug) do nothing;

-- The ElevenLabs agent built for Izdosh ("Dilnoza"). Only filled while the
-- field is still empty, so an admin's own choice is never overwritten.
update public.cc_organizations
  set elevenlabs_agent_id = 'agent_6501mae55xw6e9t9qgfvjnxgbvc9'
  where slug = 'izdosh' and elevenlabs_agent_id is null;

create table if not exists public.cc_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.cc_organizations (id) on delete cascade,
  full_name text,
  -- Digits only, with country code: 998901234567 (lib/call-center/phone.ts).
  phone text not null,
  source text not null default 'manual',
  course_interest text,
  -- Proof of consent to be called: when, and how it was given.
  consent_at timestamptz,
  consent_source text,
  status text not null default 'new' check (status in (
    'new', 'queued', 'calling', 'callback', 'qualified', 'payment_link_sent',
    'handed_to_operator', 'won', 'lost', 'do_not_call', 'unreachable'
  )),
  temperature text check (temperature in ('hot', 'warm', 'cold')),
  next_call_at timestamptz,
  attempts int not null default 0,
  last_call_at timestamptz,
  summary text,
  profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, phone)
);
create index if not exists idx_cc_leads_queue
  on public.cc_leads (organization_id, status, next_call_at);
alter table public.cc_leads enable row level security;

create table if not exists public.cc_calls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.cc_organizations (id) on delete cascade,
  lead_id uuid references public.cc_leads (id) on delete set null,
  direction text not null check (direction in ('outbound', 'inbound')),
  status text not null default 'initiated' check (status in ('initiated', 'done', 'failed', 'no_answer')),
  conversation_id text unique,
  duration_secs int,
  outcome text,
  summary text,
  transcript jsonb,
  data_collection jsonb,
  error text,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
-- Calls made from the admin panel's simulator (a browser voice session with
-- the very same agent). Kept so the admin can review the AI's analysis,
-- but they never touch a lead or count in the stats.
alter table public.cc_calls add column if not exists is_test boolean not null default false;
create index if not exists idx_cc_calls_org_created on public.cc_calls (organization_id, created_at desc);
create index if not exists idx_cc_calls_lead on public.cc_calls (lead_id, created_at desc);
alter table public.cc_calls enable row level security;

-- Dispatcher schedule (run once in the SQL editor after setting the URL and
-- CRON_SECRET; pg_cron + pg_net must be enabled). Every minute it asks the
-- app to dial whatever is due — the app itself checks the call window,
-- concurrency and the master switch, so a tick outside hours does nothing.
--
-- select cron.schedule('cc_dispatch', '* * * * *', $$
--   select net.http_post(
--     url := 'https://izdosh.uz/api/call-center/dispatch',
--     headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'content-type', 'application/json'),
--     body := '{}'::jsonb
--   );
-- $$);
