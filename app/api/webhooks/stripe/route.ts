import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { PRO_MONTHLY_PRICE_ID, PRO_ANNUAL_PRICE_ID } from "@/lib/billing";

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
 * Plan detection by Stripe Price ID / lookup_key ONLY.
 * Never by amount_total: taxes, discounts, trials, proration, or partial
 * payments change the charged total and would misclassify the plan.
 */
function planFromPrice(priceId: string | null, lookupKey?: string | null): string {
  if (priceId === PRO_ANNUAL_PRICE_ID || lookupKey === "subshield_pro_annual") return "pro_annual";
  if (priceId === PRO_MONTHLY_PRICE_ID || lookupKey === "subshield_pro_monthly") return "pro_monthly";
  // Unknown price: default monthly but log loudly. Prefer failing visible over silent misclassification.
  console.warn(`[webhook] Unknown Stripe price id=${priceId} lookup=${lookupKey}; defaulting pro_monthly`);
  return "pro_monthly";
}

async function fetchSubscriptionPrice(subscriptionId: string): Promise<{ priceId: string | null; lookupKey: string | null }> {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret || !subscriptionId) return { priceId: null, lookupKey: null };
  try {
    const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    if (!res.ok) return { priceId: null, lookupKey: null };
    const sub = await res.json();
    const item = sub?.items?.data?.[0]?.price;
    return { priceId: item?.id ?? null, lookupKey: item?.lookup_key ?? null };
  } catch {
    return { priceId: null, lookupKey: null };
  }
}

async function syncAccess(opts: {
  email?: string | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  plan?: string | null;
  active: boolean;
  statusLabel: string;
}) {
  const now = new Date().toISOString();
  const email = opts.email?.toLowerCase().trim() || null;
  if (email) {
    const { error } = await supabaseAdmin().from("subscriptions").upsert(
      { email, stripe_customer_id: opts.stripeCustomerId || null, status: opts.statusLabel, updated_at: now },
      { onConflict: "email" }
    );
    if (error) throw new Error(`subscriptions upsert failed: ${error.message}`);
  } else if (opts.stripeCustomerId) {
    const { error } = await supabaseAdmin()
      .from("subscriptions")
      .update({ status: opts.statusLabel, updated_at: now })
      .eq("stripe_customer_id", opts.stripeCustomerId);
    if (error) throw new Error(`subscriptions update failed: ${error.message}`);
  }
  let q = supabaseAdmin().from("profiles").select("id");
  if (opts.stripeCustomerId) q = q.eq("stripe_customer_id", opts.stripeCustomerId);
  else if (opts.stripeSubscriptionId) q = q.eq("stripe_subscription_id", opts.stripeSubscriptionId);
  else if (email) q = q.ilike("email", email);
  else return;
  const { data: profiles, error: pqErr } = await q.limit(5);
  if (pqErr) throw new Error(`profiles lookup failed: ${pqErr.message}`);
  const patch: Record<string, unknown> = {
    subscription_status: opts.statusLabel,
    is_pro: opts.active,
    updated_at: now,
  };
  if (opts.stripeCustomerId) patch.stripe_customer_id = opts.stripeCustomerId;
  if (opts.stripeSubscriptionId) patch.stripe_subscription_id = opts.stripeSubscriptionId;
  if (opts.plan) patch.plan = opts.plan;
  if (profiles && profiles.length > 0) {
    for (const p of profiles) {
      const { error } = await supabaseAdmin().from("profiles").update(patch).eq("id", p.id);
      if (error) throw new Error(`profiles update failed: ${error.message}`);
    }
    return;
  }
  // Profile may not exist yet (checkout raced signup). The subscriptions row
  // above is canonical; entitlement helper falls back to it. Do not fabricate
  // a profile row with an unknown auth id.
  if (email) console.warn(`[webhook] No profile yet for ${email}; subscriptions row is canonical until signup links it.`);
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

  // Durable idempotency: claim the event id first. Duplicates are acked, not reprocessed.
  // If the ledger table is unavailable, fail loudly (500 -> Stripe retries) rather than double-apply.
  if (eventId) {
    const { error: claimErr } = await supabaseAdmin()
      .from("stripe_events")
      .insert({ event_id: eventId, event_type: eventType, processed_at: new Date().toISOString() });
    if (claimErr) {
      const code = (claimErr as any).code;
      if (code === "23505") {
        return NextResponse.json({ received: true, duplicate: true });
      }
      console.error("[webhook] stripe_events claim failed", claimErr.message);
      return NextResponse.json({ error: "Webhook ledger unavailable" }, { status: 500 });
    }
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const email = (session.customer_details?.email || session.customer_email || "").toLowerCase().trim();
      const customerId = session.customer || null;
      const subscriptionId = session.subscription || null;
      let priceId: string | null = null;
      let lookupKey: string | null = null;
      if (subscriptionId) {
        const fetched = await fetchSubscriptionPrice(subscriptionId);
        priceId = fetched.priceId;
        lookupKey = fetched.lookupKey;
      }
      // Fall back to line_items on the session when subscription fetch failed.
      if (!priceId && Array.isArray(session.line_items?.data)) {
        priceId = session.line_items.data[0]?.price?.id ?? null;
        lookupKey = session.line_items.data[0]?.price?.lookup_key ?? null;
      }
      const plan = planFromPrice(priceId, lookupKey);
      const isPaid = session.payment_status === "paid" || session.mode === "subscription";
      await syncAccess({
        email: email || null,
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscriptionId,
        plan,
        active: isPaid,
        statusLabel: isPaid ? "active" : "incomplete",
      });
    } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;
      const item = subscription?.items?.data?.[0]?.price;
      const plan = planFromPrice(item?.id ?? null, item?.lookup_key ?? null);
      const status = String(subscription.status || "").toLowerCase();
      const isActive = status === "active" || status === "trialing";
      // Preserve Stripe's real status label (past_due/canceled/unpaid...) instead of collapsing to inactive.
      await syncAccess({
        email: subscription.customer_email || null,
        stripeCustomerId: subscription.customer || null,
        stripeSubscriptionId: subscription.id || null,
        plan,
        active: isActive,
        statusLabel: status || (isActive ? "active" : "canceled"),
      });
    } else if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;
      await syncAccess({ stripeCustomerId: invoice.customer || null, active: false, statusLabel: "past_due" });
    } else if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
      // Refund/dispute: revoke immediately. Reversal requires a new paid subscription event.
      const obj = event.data.object;
      await syncAccess({ stripeCustomerId: obj.customer || null, active: false, statusLabel: "canceled" });
    }
    // Record outcome on the ledger row (best effort; claim already protects idempotency).
    if (eventId) {
      await supabaseAdmin()
        .from("stripe_events")
        .update({ status_label: eventType })
        .eq("event_id", eventId);
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    // Processing failed AFTER claiming. Remove the claim so Stripe's retry can reprocess.
    if (eventId) {
      await supabaseAdmin().from("stripe_events").delete().eq("event_id", eventId);
    }
    console.error("[webhook] handler error", err);
    return NextResponse.json({ error: "Webhook handler error" }, { status: 500 });
  }
}
