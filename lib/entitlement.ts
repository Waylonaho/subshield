import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";

/**
 * Single source of truth for SubShield Pro entitlement.
 *
 * Policy (explicit, no silent fallbacks):
 * - A user is Pro only when a trusted record says so:
 *   1. subscriptions row (matched by lowercased email) with status active/trialing, OR
 *   2. profiles row (matched by id, stripe_customer_id, or stripe_subscription_id)
 *      with is_pro = true AND subscription_status in (active, trialing).
 * - past_due, canceled, incomplete, unpaid, or missing records are NOT Pro.
 *   Failed-payment grace periods, if ever offered, must be added here deliberately
 *   together with a Stripe test-mode test — never by broadening these checks ad hoc.
 * - plan === "pro" alone never grants access (legacy rows must also have is_pro).
 */

export const ENTITLED_STATUSES = ["active", "trialing"] as const;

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

  // 1. subscriptions table by email (canonical billing record written by webhook)
  if (opts.email) {
    const { data } = await admin
      .from("subscriptions")
      .select("email, status, stripe_customer_id")
      .ilike("email", opts.email.toLowerCase().trim())
      .maybeSingle();
    if (data) {
      const status = normStatus(data.status);
      return {
        ...empty,
        isPro: !!status && (ENTITLED_STATUSES as readonly string[]).includes(status),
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
  else if (opts.email) q = q.ilike("email", opts.email.toLowerCase().trim());
  else return empty;

  const { data: profile } = await q.maybeSingle();
  if (!profile) return empty;
  const status = normStatus(profile.subscription_status);
  const entitled =
    profile.is_pro === true &&
    !!status &&
    (ENTITLED_STATUSES as readonly string[]).includes(status);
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
