-- SubShieldHQ Phase 1 migrations (2026-12-30)
-- Run in Supabase SQL Editor (project: subshield). Idempotent: safe to re-run.
-- Creates durable ledgers for webhook idempotency + cron idempotency,
-- email suppression, lead UTM capture, and hardened RLS policies.

-- ---------------------------------------------------------------------------
-- 1. Stripe webhook processed-event ledger
-- ---------------------------------------------------------------------------
create table if not exists public.stripe_events (
  event_id text primary key,
  event_type text not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan text,
  status_label text,
  processed_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;
-- No client policies: service role only (RLS enabled with zero policies = deny anon/authenticated).

-- ---------------------------------------------------------------------------
-- 2. Durable email send ledger (cron idempotency)
--    unique_key examples:
--      nurture:  lead:<lead_id>:day0 | day3 | day7
--      deadline: project:<project_id>:<prelim|lien>:<days_before>:<local_date>
-- ---------------------------------------------------------------------------
create table if not exists public.email_sends (
  id uuid primary key default gen_random_uuid(),
  unique_key text not null unique,
  kind text not null,               -- 'nurture' | 'deadline'
  lead_id uuid,
  project_id uuid,
  recipient text not null,
  sequence_step text,
  status text not null default 'pending',  -- pending | sent | failed | skipped_suppressed
  resend_message_id text,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists email_sends_recipient_idx on public.email_sends (recipient);
alter table public.email_sends enable row level security;
-- service role only.

-- ---------------------------------------------------------------------------
-- 3. Email suppression list (unsubscribe / opt-out)
-- ---------------------------------------------------------------------------
create table if not exists public.email_suppressions (
  email text primary key,
  reason text not null default 'unsubscribe',
  created_at timestamptz not null default now()
);
alter table public.email_suppressions enable row level security;
-- service role only.

-- ---------------------------------------------------------------------------
-- 4. Lead UTM capture (Phase 3 instrumentation, additive)
-- ---------------------------------------------------------------------------
alter table public.lead_reminders add column if not exists utm_source text;
alter table public.lead_reminders add column if not exists utm_medium text;
alter table public.lead_reminders add column if not exists utm_campaign text;
alter table public.lead_reminders add column if not exists unsubscribed_at timestamptz;

-- ---------------------------------------------------------------------------
-- 5. RLS: projects — owner-only CRUD bound to auth.uid()
-- ---------------------------------------------------------------------------
alter table public.projects enable row level security;

drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own" on public.projects
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own" on public.projects
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own" on public.projects
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own" on public.projects
  for delete to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 6. RLS: profiles — users may read/update only their own row, and may never
--    self-grant Pro fields. Column-level hardening is enforced by trigger:
--    is_pro / subscription_status / plan / stripe_* can only change via the
--    service role (webhook). Direct authenticated updates to those columns
--    are reverted to the previous values.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.protect_profile_billing_fields()
returns trigger
language plpgsql
security definer
as $$
begin
  -- service_role bypasses RLS and is trusted (webhook/cron writes)
  if auth.role() = 'service_role' then
    return new;
  end if;
  new.is_pro := old.is_pro;
  new.subscription_status := old.subscription_status;
  new.plan := old.plan;
  new.stripe_customer_id := old.stripe_customer_id;
  new.stripe_subscription_id := old.stripe_subscription_id;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_billing_fields on public.profiles;
create trigger trg_protect_profile_billing_fields
  before update on public.profiles
  for each row execute function public.protect_profile_billing_fields();

-- ---------------------------------------------------------------------------
-- 7. RLS: subscriptions — read own by email match only; no client writes.
-- ---------------------------------------------------------------------------
alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own" on public.subscriptions
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

-- ---------------------------------------------------------------------------
-- 8. RLS: lead_reminders — no authenticated access (service role writes only).
-- ---------------------------------------------------------------------------
alter table public.lead_reminders enable row level security;
-- intentionally no policies: anon/authenticated denied, service_role bypasses.

-- ---------------------------------------------------------------------------
-- 9. First-party analytics events (Phase 3 instrumentation)
-- ---------------------------------------------------------------------------
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event text not null,
  path text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  created_at timestamptz not null default now()
);
create index if not exists analytics_events_event_idx on public.analytics_events (event, created_at desc);
alter table public.analytics_events enable row level security;
-- service role only.
