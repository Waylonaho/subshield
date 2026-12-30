import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { normalizeEmail, verifyUnsubscribe, unsubscribeConfigured, esc } from "@/lib/emailSafety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function page(html: string, status: number) {
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>SubShieldHQ Email Preferences</title></head>
    <body style="font-family: Arial, sans-serif; background: #020617; color: #e2e8f0; margin: 0; padding: 24px;">
      <div style="max-width: 560px; margin: 40px auto; background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 28px;">
        <div style="font-weight: bold; font-size: 18px; color: #ffffff;">Sub<span style="color: #f59e0b;">Shield</span>HQ</div>
        ${html}
        <p style="font-size: 13px; color: #94a3b8;">Questions? Email <a href="mailto:support@subshieldhq.com" style="color: #f59e0b;">support@subshieldhq.com</a></p>
      </div>
    </body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

async function suppress(email: string): Promise<boolean> {
  const { error } = await supabaseAdmin()
    .from("email_suppressions")
    .upsert({ email, reason: "unsubscribe" }, { onConflict: "email" });
  if (error) {
    console.error("[unsubscribe] suppression upsert failed:", error.message);
    return false;
  }
  const { error: leadErr } = await supabaseAdmin()
    .from("lead_reminders")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("email", email);
  if (leadErr) console.error("[unsubscribe] lead mark failed:", leadErr.message);
  return true;
}

/**
 * GET never changes state (mail scanners pre-fetch links). A valid token
 * renders a confirmation page; the opt-out happens only on POST below.
 * RFC 8058: mailbox providers POST to this URL with List-Unsubscribe-Post.
 */
export async function GET(req: Request) {
  if (!unsubscribeConfigured()) {
    console.error("[unsubscribe] secret not configured; refusing");
    return page(`<p style="color: #991b1b; font-size: 15px; line-height: 1.6;">Email preferences are temporarily unavailable. Reply to any SubShieldHQ email and we will remove you manually.</p>`, 500);
  }
  const url = new URL(req.url);
  const email = normalizeEmail(url.searchParams.get("email") || "");
  const token = url.searchParams.get("token") || "";
  if (!email || !verifyUnsubscribe(email, token)) {
    return page(`<p style="color: #991b1b; font-size: 15px; line-height: 1.6;">This unsubscribe link is invalid or expired. Reply to any SubShieldHQ email and we will remove you manually.</p>`, 400);
  }
  const action = `/api/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
  return page(
    `<p style="font-size: 15px; line-height: 1.6; color: #e2e8f0;">Unsubscribe <strong>${esc(email)}</strong> from SubShieldHQ marketing and reminder email?</p>
     <p style="font-size: 13px; color: #94a3b8; line-height: 1.6;">Transactional account notices (such as sign-in links you request) may still be sent. This button is the only step — opening this page did not unsubscribe you.</p>
     <form method="POST" action="${esc(action)}">
       <button type="submit" style="background: #f59e0b; color: #0f172a; font-weight: bold; font-size: 14px; border: none; border-radius: 8px; padding: 10px 18px; cursor: pointer;">Yes, unsubscribe me</button>
     </form>`,
    200
  );
}

export async function POST(req: Request) {
  const isForm = (req.headers.get("content-type") || "").includes("application/x-www-form-urlencoded");
  const url = new URL(req.url);
  let email: string | null = null;
  let token = "";

  if (isForm) {
    // Browser confirmation form AND RFC 8058 one-click POST both land here.
    // RFC 8058 body is List-Unsubscribe=One-Click with email+token in the URL.
    const form = await req.formData().catch(() => null);
    email = normalizeEmail(url.searchParams.get("email") || String(form?.get("email") || ""));
    token = url.searchParams.get("token") || String(form?.get("token") || "");
  } else {
    const body = await req.json().catch(() => null);
    email = normalizeEmail(body?.email || url.searchParams.get("email") || "");
    token = String(body?.token || url.searchParams.get("token") || "");
  }

  if (!unsubscribeConfigured()) {
    console.error("[unsubscribe] secret not configured; refusing");
    return NextResponse.json({ error: "Unsubscribe is not configured" }, { status: 500 });
  }
  if (!email || !verifyUnsubscribe(email, token)) {
    if (isForm) {
      return page(`<p style="color: #991b1b; font-size: 15px; line-height: 1.6;">This unsubscribe link is invalid or expired. Reply to any SubShieldHQ email and we will remove you manually.</p>`, 400);
    }
    return NextResponse.json({ error: "Invalid unsubscribe token" }, { status: 400 });
  }
  const ok = await suppress(email);
  if (isForm) {
    return ok
      ? page(`<p style="color: #065f46; font-size: 15px; line-height: 1.6;">You have been unsubscribed from SubShieldHQ marketing and reminder email. Transactional account notices (such as sign-in links) may still be sent when you request them.</p>`, 200)
      : page(`<p style="color: #991b1b; font-size: 15px; line-height: 1.6;">We could not process that unsubscribe just now. Please email support@subshieldhq.com and we will remove you manually.</p>`, 500);
  }
  return ok
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "Failed to unsubscribe" }, { status: 500 });
}
