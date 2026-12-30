import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { PRO_MONTHLY_PRICE_ID, PRO_ANNUAL_PRICE_ID } from "@/lib/billing";
import { ENTITLED_STATUSES } from "@/lib/entitlement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Lazy admin client: module-load must not throw during `next build`
// page-data collection when env vars are absent locally.
let _admin: any = null; // untyped schema (no generated Database types in repo)
function supabaseAdmin() {
  if (!_admin) {
    _admin = createClient(
      normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) || "https://placeholder.supabase.co",
      process.env.SUPABASE_SERVICE_ROLE_KEY || "placeholder-service-key"
    );
  }
  return _admin;
}

function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(",");
  const timestamp = parts.find((p) => p.startsWith("t="))?.split("=")[1];
  // Accept ANY v1 signature (rotation can send multiple); verify against each.
  const signatures = parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.split("=")[1])
    .filter(Boolean);
  if (!timestamp || signatures.length === 0) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex");
  return signatures.some((sig) => {
    try {
      return sig.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    } catch {
      return false;
    }
  });
}

/**
 * FAIL-CLOSED plan detection by Stripe Price ID / lookup_key ONLY.
 * Returns null for anything unverified (unknown price, missing price,
 * unapproved product). Callers must NOT grant access on null: they return
 * 5xx so Stripe retries, or revoke when the subscription itself is gone.
 * Never by amount_total: taxes, discounts, trials, and proration change
 * the charged total and would misclassify the plan.
 */
function planFromPrice(priceId: string | null, lookupKey?: string | null): "pro_monthly" | "pro_annual" | null {
  if (priceId === PRO_ANNUAL_PRICE_ID || lookupKey === "subshield_pro_annual") return "pro_annual";
  if (priceId === PRO_MONTHLY_PRICE_ID || lookupKey === "subshield_pro_monthly") return "pro_monthly";
  return null;
}

type StripeSub = {
  id: string;
  customer: string | null;
  status: string;
  email: string | null;
  priceId: string | null;
  lookupKey: string | null;
  plan: "pro_monthly" | "pro_annual" | null;
};

/** Fetch the CURRENT canonical subscription state from Stripe. Throws on any failure. */
async function fetchStripeSubscription(subscriptionId: string): Promise<StripeSub> {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error("STRIPE_SECRET_KEY is not configured");
  const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (!res.ok) throw new Error(`Stripe subscription fetch failed (${res.status})`);
  const sub: any = await res.json();
  const item = sub?.items?.data?.[0]?.price;
  const priceId: string | null = item?.id ?? null;
  const lookupKey: string | null = item?.lookup_key ?? null;
  return {
    id: sub.id,
    customer: typeof sub.customer === "string" ? sub.customer : null,
    status: String(sub.status || "").toLowerCase(),
    email: sub.customer_email || sub.customer_details?.email || null,
    priceId,
    lookupKey,
    plan: planFromPrice(priceId, lookupKey),
  };
}

/**
 * Reconcile local billing rows against the CURRENT Stripe subscription
 * state. This is the out-of-order defense: whatever event triggered us, the
 * state we write is Stripe's present truth, so a delayed older event can
 * never resurrect a canceled subscription or hide a newer past-due one.
 * Throws on any DB error (caller returns 5xx and keeps the claim retryable).
 */
async function syncFromStripeSubscription(sub: StripeSub, fallbackEmail?: string | null) {
  const now = new Date().toISOString();
  const active = (ENTITLED_STATUSES as readonly string[]).includes(sub.status);
  const statusLabel = sub.status || (active ? "active" : "canceled");
  const email = (sub.email || fallbackEmail || "")?.toLowerCase().trim() || null;
  const plan = sub.plan;

  // subscriptions row (canonical, keyed by email when known)
  if (email) {
    const { error } = await supabaseAdmin().from("subscriptions").upsert(
      { email, stripe_customer_id: sub.customer, status: statusLabel, updated_at: now },
      { onConflict: "email" }
    );
    if (error) throw new Error(`subscriptions upsert failed: ${error.message}`);
  } else if (sub.customer) {
    const { error } = await supabaseAdmin()
      .from("subscriptions")
      .update({ status: statusLabel, updated_at: now })
      .eq("stripe_customer_id", sub.customer);
    if (error) throw new Error(`subscriptions update failed: ${error.message}`);
  }

  // profiles rows linked by customer / subscription / email
  let q = supabaseAdmin().from("profiles").select("id");
  if (sub.customer) q = q.eq("stripe_customer_id", sub.customer);
  else if (email) q = q.ilike("email", email);
  else return;
  const { data: profiles, error: pqErr } = await q.limit(5);
  if (pqErr) throw new Error(`profiles lookup failed: ${pqErr.message}`);
  if (!profiles || profiles.length === 0) {
    // Also try by subscription id (profile may carry it before customer).
    const { data: bySub, error: subErr } = await supabaseAdmin()
      .from("profiles")
      .select("id")
      .eq("stripe_subscription_id", sub.id)
      .limit(5);
    if (subErr) throw new Error(`profiles lookup (subscription) failed: ${subErr.message}`);
    if (!bySub || bySub.length === 0) {
      if (email) console.warn(`[webhook] No profile yet for ${email}; subscriptions row is canonical until signup links it.`);
      return;
    }
    await patchProfiles(bySub, sub, statusLabel, active, plan, now);
    return;
  }
  await patchProfiles(profiles, sub, statusLabel, active, plan, now);
}

async function patchProfiles(
  profiles: Array<{ id: string }>,
  sub: StripeSub,
  statusLabel: string,
  active: boolean,
  plan: string | null,
  now: string
) {
  const patch: Record<string, unknown> = {
    subscription_status: statusLabel,
    is_pro: active,
    updated_at: now,
  };
  if (sub.customer) patch.stripe_customer_id = sub.customer;
  patch.stripe_subscription_id = sub.id;
  if (plan) patch.plan = plan;
  for (const p of profiles) {
    const { error } = await supabaseAdmin().from("profiles").update(patch).eq("id", p.id);
    if (error) throw new Error(`profiles update failed: ${error.message}`);
  }
}

/** Revoke access for a customer with no live subscription to reconcile against. */
async function revokeByCustomer(customerId: string | null, statusLabel: string) {
  if (!customerId) throw new Error("revoke requires a Stripe customer id");
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin()
    .from("subscriptions")
    .update({ status: statusLabel, updated_at: now })
    .eq("stripe_customer_id", customerId);
  if (error) throw new Error(`subscriptions revoke failed: ${error.message}`);
  const { data: profiles, error: pqErr } = await supabaseAdmin()
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .limit(5);
  if (pqErr) throw new Error(`profiles lookup failed: ${pqErr.message}`);
  for (const p of profiles || []) {
    const { error } = await supabaseAdmin()
      .from("profiles")
      .update({ subscription_status: statusLabel, is_pro: false, updated_at: now })
      .eq("id", p.id);
    if (error) throw new Error(`profiles revoke failed: ${error.message}`);
  }
}

// A processing claim older than this is considered crashed/abandoned and may
// be reclaimed by a later delivery. Fresh claims are never acked as done.
const STALE_CLAIM_MS = 10 * 60 * 1000;

type ClaimResult =
  | { kind: "claimed" }
  | { kind: "completed" }
  | { kind: "inflight" };

async function claimEvent(eventId: string, eventType: string): Promise<ClaimResult> {
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin()
    .from("stripe_events")
    .insert({ event_id: eventId, event_type: eventType, status: "processing", locked_at: now, processed_at: now });
  if (!error) return { kind: "claimed" };
  if ((error as any).code !== "23505") {
    throw new Error(`stripe_events claim failed: ${error.message}`);
  }
  // Row exists: only a definitively completed row may short-circuit.
  const { data, error: readErr } = await supabaseAdmin()
    .from("stripe_events")
    .select("status, locked_at")
    .eq("event_id", eventId)
    .maybeSingle();
  if (readErr || !data) throw new Error("stripe_events row unreadable after conflict");
  if (data.status === "completed") return { kind: "completed" };
  const lockedAt = data.locked_at ? new Date(data.locked_at).getTime() : 0;
  const stale = !Number.isFinite(lockedAt) || Date.now() - lockedAt > STALE_CLAIM_MS;
  if (!stale && data.status === "processing") return { kind: "inflight" };
  // failed, or processing-but-stale (crashed): reclaim by refreshing the lock.
  const { data: reclaimed, error: updErr } = await supabaseAdmin()
    .from("stripe_events")
    .update({ status: "processing", locked_at: now, processed_at: now })
    .eq("event_id", eventId)
    .eq("status", data.status)
    .select("event_id");
  if (updErr) throw new Error(`stripe_events reclaim failed: ${updErr.message}`);
  if (reclaimed && reclaimed.length > 0) return { kind: "claimed" };
  return { kind: "inflight" }; // lost the race to another worker; do not ack
}

async function markEvent(eventId: string, status: "completed" | "failed", note?: string) {
  const { error } = await supabaseAdmin()
    .from("stripe_events")
    .update({ status, status_label: note ?? status, processed_at: new Date().toISOString() })
    .eq("event_id", eventId);
  if (error) throw new Error(`stripe_events ${status} update failed: ${error.message}`);
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature") || "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!verifyStripeSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const eventId: string | null = event?.id ?? null;
  const eventType: string = event?.type ?? "";
  if (!eventId) {
    // Without an idempotency key we cannot safely process; ask Stripe to retry.
    return NextResponse.json({ error: "Missing event id" }, { status: 500 });
  }

  let claim: ClaimResult;
  try {
    claim = await claimEvent(eventId, eventType);
  } catch (err: any) {
    console.error("[webhook] claim failed", err?.message || err);
    return NextResponse.json({ error: "Webhook ledger unavailable" }, { status: 500 });
  }
  if (claim.kind === "completed") {
    return NextResponse.json({ received: true, duplicate: true });
  }
  if (claim.kind === "inflight") {
    // Another attempt owns this event. Return 5xx (NOT 200) so Stripe retries
    // after that attempt finishes, instead of acking work that may never land.
    return NextResponse.json({ error: "Event already processing" }, { status: 503 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const email = (session.customer_details?.email || session.customer_email || "").toLowerCase().trim() || null;
      const subscriptionId = typeof session.subscription === "string" ? session.subscription : null;
      if (!subscriptionId) {
        // One-time payment or malformed session: nothing to grant. If the
        // session carries an approved price in line_items we still refuse
        // to grant Pro without a verified subscription (fail closed).
        throw new Error("checkout.session.completed without subscription id; refusing to grant access");
      }
      // Reconcile against Stripe's CURRENT subscription state. The session's
      // payment_status alone never grants access.
      const sub = await fetchStripeSubscription(subscriptionId);
      if (!sub.plan) {
        throw new Error(`unverified price on subscription ${subscriptionId} (price=${sub.priceId}); refusing to grant access`);
      }
      await syncFromStripeSubscription(sub, email);
    } else if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.deleted"
    ) {
      const subscriptionId = event.data.object?.id;
      if (!subscriptionId) throw new Error("subscription event without id");
      let sub: StripeSub;
      try {
        sub = await fetchStripeSubscription(subscriptionId);
      } catch (e: any) {
        if (event.type === "customer.subscription.deleted") {
          // Subscription is gone from Stripe: revoke, never resurrect.
          const customerId = event.data.object?.customer || null;
          await revokeByCustomer(customerId, "canceled");
          await markEvent(eventId, "completed", eventType);
          return NextResponse.json({ received: true });
        }
        throw e;
      }
      if (!sub.plan && (ENTITLED_STATUSES as readonly string[]).includes(sub.status)) {
        // Active/trialing but on an unapproved price: fail closed + retry
        // rather than granting Pro for an unverified product.
        throw new Error(`unverified price on subscription ${subscriptionId} (price=${sub.priceId}); refusing to grant access`);
      }
      await syncFromStripeSubscription(sub, event.data.object?.customer_email || null);
    } else if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;
      const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : null;
      if (subscriptionId) {
        // Reconcile: Stripe's current status decides (past_due/unpaid/...).
        const sub = await fetchStripeSubscription(subscriptionId);
        await syncFromStripeSubscription(sub, invoice.customer_email || null);
      } else {
        await revokeByCustomer(invoice.customer || null, "past_due");
      }
    } else if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
      const obj = event.data.object;
      const subscriptionId =
        typeof obj.subscription === "string" ? obj.subscription :
        typeof obj.invoice === "string" ? null : null;
      if (subscriptionId) {
        const sub = await fetchStripeSubscription(subscriptionId);
        await syncFromStripeSubscription(sub, null);
      } else {
        // Refund/dispute with no reconcilable subscription: revoke now.
        // A later verified paid subscription event restores access.
        await revokeByCustomer(obj.customer || null, "canceled");
      }
    }
    // Unhandled event types are acked as completed no-ops (Stripe may send
    // many types; only the ones above mutate billing state).
    await markEvent(eventId, "completed", eventType);
    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error("[webhook] handler error", err?.message || err);
    try {
      await markEvent(eventId, "failed", String(err?.message || "handler error").slice(0, 300));
    } catch (markErr: any) {
      console.error("[webhook] failed-mark error", markErr?.message || markErr);
    }
    return NextResponse.json({ error: "Webhook handler error" }, { status: 500 });
  }
}
