import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { normalizeEmail, verifyUnsubscribe } from "@/lib/emailSafety";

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

function page(message: string, ok: boolean) {
  const color = ok ? "#065f46" : "#991b1b";
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>SubShieldHQ Email Preferences</title></head>
    <body style="font-family: Arial, sans-serif; background: #020617; color: #e2e8f0; margin: 0; padding: 24px;">
      <div style="max-width: 560px; margin: 40px auto; background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 28px;">
        <div style="font-weight: bold; font-size: 18px; color: #ffffff;">Sub<span style="color: #f59e0b;">Shield</span>HQ</div>
        <p style="color: ${color}; font-size: 15px; line-height: 1.6;">${message}</p>
        <p style="font-size: 13px; color: #94a3b8;">Questions? Email <a href="mailto:support@subshieldhq.com" style="color: #f59e0b;">support@subshieldhq.com</a></p>
      </div>
    </body></html>`,
    { status: ok ? 200 : 400, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const email = normalizeEmail(url.searchParams.get("email") || "");
  const token = url.searchParams.get("token") || "";
  if (!email || !verifyUnsubscribe(email, token)) {
    return page("This unsubscribe link is invalid or expired. Reply to any SubShieldHQ email and we will remove you manually.", false);
  }

  const { error } = await supabaseAdmin()
    .from("email_suppressions")
    .upsert({ email, reason: "unsubscribe" }, { onConflict: "email" });
  if (error) {
    console.error("[unsubscribe] suppression upsert failed:", error.message);
    return page("We could not process that unsubscribe just now. Please email support@subshieldhq.com and we will remove you manually.", false);
  }

  // Mark lead rows unsubscribed (best effort, visible in logs on failure).
  const { error: leadErr } = await supabaseAdmin()
    .from("lead_reminders")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("email", email);
  if (leadErr) console.error("[unsubscribe] lead mark failed:", leadErr.message);

  return page("You have been unsubscribed from SubShieldHQ marketing and reminder email. Transactional account notices (such as sign-in links) may still be sent when you request them.", true);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const email = normalizeEmail(body?.email || "");
  const token = String(body?.token || "");
  if (!email || !verifyUnsubscribe(email, token)) {
    return NextResponse.json({ error: "Invalid unsubscribe token" }, { status: 400 });
  }
  const { error } = await supabaseAdmin()
    .from("email_suppressions")
    .upsert({ email, reason: "unsubscribe" }, { onConflict: "email" });
  if (error) return NextResponse.json({ error: "Failed to unsubscribe" }, { status: 500 });
  return NextResponse.json({ success: true });
}
