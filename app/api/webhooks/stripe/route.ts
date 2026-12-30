import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseAdmin = createClient(
  normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(",");
  const timestamp = parts.find((p) => p.startsWith("t="))?.split("=")[1];
  const v1Signature = parts.find((p) => p.startsWith("v1="))?.split("=")[1];
  if (!timestamp || !v1Signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedSig = crypto.createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex");
  try { return crypto.timingSafeEqual(Buffer.from(v1Signature), Buffer.from(expectedSig)); } catch { return false; }
}

const ANNUAL_PRICE_ID = "price_1UsHmeExAhyImJqskqgmcA7H";
const ANNUAL_LOOKUP_KEY = "subshield_pro_annual";

async function fetchSubscriptionPriceId(subscriptionId: string): Promise<string | null> {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret || !subscriptionId) return null;
  try {
    const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, { headers: { Authorization: `Bearer ${secret}` } });
    if (!res.ok) return null;
    const sub = await res.json();
    return sub?.items?.data?.[0]?.price?.id ?? null;
  } catch { return null; }
}

async function syncAccess(opts: { email?: string | null; stripeCustomerId?: string | null; stripeSubscriptionId?: string | null; plan?: string | null; active: boolean; statusLabel: string }) {
  const now = new Date().toISOString();
  const email = opts.email?.toLowerCase().trim() || null;
  if (email) {
    const { error: subErr } = await supabaseAdmin.from("subscriptions").upsert({ email, stripe_customer_id: opts.stripeCustomerId || null, status: opts.statusLabel, updated_at: now }, { onConflict: "email" });
    if (subErr) throw new Error(`subscriptions upsert failed: ${subErr.message}`);
  } else if (opts.stripeCustomerId) {
    await supabaseAdmin.from("subscriptions").update({ status: opts.statusLabel, updated_at: now }).eq("stripe_customer_id", opts.stripeCustomerId);
  }
  let profileQuery = supabaseAdmin.from("profiles").select("id");
  if (opts.stripeCustomerId) profileQuery = profileQuery.eq("stripe_customer_id", opts.stripeCustomerId);
  else if (opts.stripeSubscriptionId) profileQuery = profileQuery.eq("stripe_subscription_id", opts.stripeSubscriptionId);
  else if (email) profileQuery = profileQuery.ilike("email", email);
  else return;
  const { data: profiles } = await profileQuery.limit(5);
  const patch: Record<string, unknown> = { subscription_status: opts.statusLabel, is_pro: opts.active, updated_at: now };
  if (opts.stripeCustomerId) patch.stripe_customer_id = opts.stripeCustomerId;
  if (opts.stripeSubscriptionId) patch.stripe_subscription_id = opts.stripeSubscriptionId;
  if (opts.plan) patch.plan = opts.plan;
  if (profiles && profiles.length > 0) {
    for (const p of profiles) { const { error: profErr } = await supabaseAdmin.from("profiles").update(patch).eq("id", p.id); if (profErr) throw new Error(`profiles update failed: ${profErr.message}`); }
    return;
  }
  if (email && opts.stripeCustomerId) {
    const { data: byEmail } = await supabaseAdmin.from("profiles").select("id").ilike("email", email).limit(5);
    if (byEmail) for (const p of byEmail) { const { error: profErr2 } = await supabaseAdmin.from("profiles").update(patch).eq("id", p.id); if (profErr2) throw new Error(`profiles update (by email) failed: ${profErr2.message}`); }
  }
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature") || "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!verifyStripeSignature(rawBody, signature, webhookSecret)) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  let event: any;
  try { event = JSON.parse(rawBody); } catch { return NextResponse.json({ error: "Invalid payload" }, { status: 400 }); }
  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const email = (session.customer_details?.email || session.customer_email || "").toLowerCase().trim();
      const customerId = session.customer || null;
      const subscriptionId = session.subscription || null;
      let priceId: string | null = null;
      if (subscriptionId) priceId = await fetchSubscriptionPriceId(subscriptionId);
      const plan = priceId === ANNUAL_PRICE_ID || session.amount_total === 17900 ? "pro_annual" : "pro_monthly";
      const isPaid = session.payment_status === "paid" || session.mode === "subscription";
      await syncAccess({ email: email || null, stripeCustomerId: customerId, stripeSubscriptionId: subscriptionId, plan, active: isPaid, statusLabel: isPaid ? "active" : "inactive" });
    } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;
      const priceId = subscription?.items?.data?.[0]?.price?.id ?? null;
      const lookupKey = subscription?.items?.data?.[0]?.price?.lookup_key ?? null;
      const plan = priceId === ANNUAL_PRICE_ID || lookupKey === ANNUAL_LOOKUP_KEY ? "pro_annual" : "pro_monthly";
      const isActive = subscription.status === "active" || subscription.status === "trialing";
      await syncAccess({ email: subscription.customer_email || null, stripeCustomerId: subscription.customer || null, stripeSubscriptionId: subscription.id || null, plan, active: isActive, statusLabel: isActive ? "active" : "inactive" });
    } else if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;
      await syncAccess({ stripeCustomerId: invoice.customer || null, active: false, statusLabel: "past_due" });
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Stripe webhook handler error", err);
    return NextResponse.json({ error: "Webhook handler error" }, { status: 500 });
  }
}
