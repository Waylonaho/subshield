import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";

/**
 * Single source of truth for SubShield Pro entitlement.
 *
 * Policy (explicit, fail-closed, no silent fallbacks):
 * - A user is Pro only when a trusted record says so AND every lookup that
 *   was attempted succeeded. Any database error makes the check FAIL CLOSED
 *   (isPro=false) rather than guessing from a second table.
 *   1. subscriptions row (matched by lowercased email) with status active/trialing, OR
 *   2. profiles row (matched by id, stripe_customer_id, or stripe_subscription_id)
 *      with is_pro = true AND subscription_status in (active, trialing).
 * - When a subscriptions row exists it is authoritative for that email: a
 *   stale "active" there wins only because the webhook is the sole writer
 *   and reconciles it against Stripe (see webhook route). Callers must not
 *   invent their own fallback logic.
 * - past_due, canceled, incomplete, unpaid, or missing records are NOT Pro.
 * - plan === "pro" alone never grants access (legacy rows must also have is_pro).
 */
export const ENTITLED_STATUSES = ["active", "trialing"] as const;
export const MAX_ACTIVE_PROJECTS = 30;

export type Entitlement = {
  isPro: boolean;
  plan: string | null;
  status: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  email: string | null;
  source: "subscriptions" | "profiles" | null;
};

export function getSupabaseAdmin(): SupabaseClient {
  return createClient(
    normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function normStatus(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return s || null;
}

function isEntitledStatus(status: string | null): boolean {
  return !!status && (ENTITLED_STATUSES as readonly string[]).includes(status);
}

export async function getEntitlement(
  admin: SupabaseClient,
  opts: {
    userId?: string | null;
    email?: string | null;
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
  }
): Promise<Entitlement> {
  const empty: Entitlement = {
    isPro: false,
    plan: null,
    status: null,
    stripeCustomerId: opts.stripeCustomerId ?? null,
    stripeSubscriptionId: opts.stripeSubscriptionId ?? null,
    email: opts.email?.toLowerCase().trim() ?? null,
    source: null,
  };
  const email = opts.email?.toLowerCase().trim() || null;

  // 1. subscriptions table by email (canonical billing record written by webhook)
  if (email) {
    const { data, error } = await admin
      .from("subscriptions")
      .select("email, status, stripe_customer_id")
      .ilike("email", email)
      .maybeSingle();
    if (error) {
      // FAIL CLOSED: a broken billing lookup must never grant access from
      // a secondary table guess.
      console.error("[entitlement] subscriptions lookup failed; denying:", error.message);
      return empty;
    }
    if (data) {
      const status = normStatus(data.status);
      return {
        ...empty,
        isPro: isEntitledStatus(status),
        status,
        stripeCustomerId: data.stripe_customer_id ?? empty.stripeCustomerId,
        source: "subscriptions",
      };
    }
  }

  // 2. profiles table by id / stripe ids / email
  let q = admin
    .from("profiles")
    .select("id, email, subscription_status, is_pro, plan, stripe_customer_id, stripe_subscription_id");
  if (opts.userId) q = q.eq("id", opts.userId);
  else if (opts.stripeCustomerId) q = q.eq("stripe_customer_id", opts.stripeCustomerId);
  else if (opts.stripeSubscriptionId) q = q.eq("stripe_subscription_id", opts.stripeSubscriptionId);
  else if (email) q = q.ilike("email", email);
  else return empty;

  const { data: profile, error: profileErr } = await q.maybeSingle();
  if (profileErr) {
    console.error("[entitlement] profiles lookup failed; denying:", profileErr.message);
    return empty;
  }
  if (!profile) return empty;
  const status = normStatus(profile.subscription_status);
  const entitled = profile.is_pro === true && isEntitledStatus(status);
  return {
    isPro: entitled,
    plan: profile.plan ?? null,
    status,
    stripeCustomerId: profile.stripe_customer_id ?? empty.stripeCustomerId,
    stripeSubscriptionId: profile.stripe_subscription_id ?? empty.stripeSubscriptionId,
    email: profile.email?.toLowerCase().trim() ?? empty.email,
    source: "profiles",
  };
}

/**
 * Count a user's tracked projects. Throws on database error so callers can
 * fail closed instead of treating "unknown" as "under the limit".
 */
export async function countUserProjects(admin: SupabaseClient, userId: string): Promise<number> {
  const { count, error } = await admin
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (error) throw new Error(`projects count failed: ${error.message}`);
  return count ?? 0;
}
