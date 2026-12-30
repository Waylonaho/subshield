-- SubShieldHQ P0 bulletproofing migration (2026-12-30)
-- Additive and idempotent: safe to run once (or re-run). The Phase-1 ledger
-- tables and lead columns already exist in production; this migration adds
-- the missing state columns, a monotonic billing version, and the
-- server-side Pro / 30-project enforcement trigger.
-- Run in the Supabase SQL Editor for project qxvkltqkcccyfgyekhoz.

-- 1. Webhook ledger: processing / completed / failed states with a lock time
--    so an in-flight or crashed claim is never acked as "duplicate".
alter table public.stripe_events add column if not exists status text not null default 'processing';
alter table public.stripe_events add column if not exists locked_at timestamptz not null default now();
alter table public.stripe_events add column if not exists error text;
-- Rows created before this migration were fully processed when written.
update public.stripe_events set status = 'completed' where status is null or status = '';

-- 2. Email ledger: attempt counter for durable failure history.
alter table public.email_sends add column if not exists attempts int not null default 0;

-- 3. Monotonic billing version (Stripe subscription "current_period_end" is
--    not stored; updated_at ordering + Stripe reconciliation in the webhook
--    handler is the primary guard. This column records last reconcile time.)
alter table public.subscriptions add column if not exists stripe_updated_at timestamptz;
alter table public.profiles add column if not exists stripe_updated_at timestamptz;

-- 4. Server-side enforcement: authenticated inserts into projects require
--    Pro entitlement (subscriptions active/trialing by email, or profile
--    is_pro + active/trialing) and respect the 30-active-project maximum.
--    Service-role writes (admin/cron) bypass, mirroring the profiles trigger.
create or replace function public.enforce_project_limits()
returns trigger
language plpgsql
security definer
as $$
declare
  v_email text;
  v_is_pro boolean := false;
  v_count int;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  v_email := lower(coalesce(new.user_email, auth.jwt() ->> 'email', ''));
  select exists (
    select 1 from public.subscriptions s
    where lower(s.email) = v_email and lower(s.status) in ('active','trialing')
  ) or exists (
    select 1 from public.profiles p
    where p.id = new.user_id and p.is_pro = true
      and lower(coalesce(p.subscription_status,'')) in ('active','trialing')
  ) into v_is_pro;
  if not v_is_pro then
    raise exception 'SubShield Pro is required to save tracked jobs';
  end if;
  select count(*) into v_count from public.projects where user_id = new.user_id;
  if v_count >= 30 then
    raise exception 'Pro accounts support up to 30 active projects';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_project_limits on public.projects;
create trigger trg_enforce_project_limits
  before insert on public.projects
  for each row execute function public.enforce_project_limits();
