import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRODUCTION_RETURN_URL = "https://www.subshieldhq.com/dashboard";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "").trim();

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in again." },
        { status: 401 }
      );
    }

    const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Server Supabase configuration missing." },
        { status: 500 }
      );
    }

    if (!stripeSecretKey) {
      return NextResponse.json(
        { error: "STRIPE_SECRET_KEY is not configured in environment variables." },
        { status: 500 }
      );
    }

    // Verify user session JWT
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey);
    const {
      data: { user },
      error: authError,
    } = await supabaseAuth.auth.getUser(token);

    if (authError || !user?.email) {
      return NextResponse.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    // Fetch Stripe customer ID via service role (subscriptions row, then profiles fallback)
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    let stripeCustomerId: string | null = null;

    const { data: subRecord } = await supabaseAdmin
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("email", user.email.toLowerCase())
      .maybeSingle();
    stripeCustomerId = subRecord?.stripe_customer_id ?? null;

    if (!stripeCustomerId) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("stripe_customer_id")
        .eq("id", user.id)
        .maybeSingle();
      stripeCustomerId = profile?.stripe_customer_id ?? null;
    }

    if (!stripeCustomerId) {
      return NextResponse.json(
        {
          error:
            "No Stripe customer record found for this account. Contact support@subshieldhq.com for assistance.",
        },
        { status: 404 }
      );
    }

    // Hardened: fixed production return URL. Never trust the request Origin.
    const formBody = new URLSearchParams({
      customer: stripeCustomerId,
      return_url: PRODUCTION_RETURN_URL,
    });

    const stripeRes = await fetch(
      "https://api.stripe.com/v1/billing_portal/sessions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formBody.toString(),
      }
    );

    const stripeData = await stripeRes.json();

    if (!stripeRes.ok || !stripeData.url) {
      return NextResponse.json(
        {
          error:
            stripeData?.error?.message ||
            "Failed to create Stripe billing portal session.",
        },
        { status: stripeRes.status || 500 }
      );
    }

    return NextResponse.json({ url: stripeData.url });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to create billing portal session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
