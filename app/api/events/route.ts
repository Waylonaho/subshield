import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { bounded, rateLimited, clientIp } from "@/lib/emailSafety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EVENTS = new Set([
  "calculator_completed",
  "document_copy_sent",
  "magic_link_sent",
  "checkout_clicked",
  "scanner_run",
  "scanner_denied",
  "affiliate_clicked",
  "portal_opened",
]);

/**
 * First-party conversion events. Stored in `analytics_events` when the table
 * exists (see migration); otherwise acknowledged without error so tracking
 * never breaks the user experience. No IP/user-agent fingerprint storage:
 * only a coarse rate-limit bucket key is used transiently in-process.
 */
export async function POST(req: Request) {
  try {
    if (rateLimited(`events:${clientIp(req)}`, 60, 60 * 1000)) {
      return NextResponse.json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    const event = String(body?.event || "");
    if (!ALLOWED_EVENTS.has(event)) {
      return NextResponse.json({ ok: true });
    }
    const utmSource = bounded(body?.utm?.source, 80) || null;
    const utmMedium = bounded(body?.utm?.medium, 80) || null;
    const utmCampaign = bounded(body?.utm?.campaign, 120) || null;
    const path = bounded(body?.path, 200) || null;

    const url = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && key) {
      try {
        const supabase = createClient(url, key);
        const { error } = await supabase.from("analytics_events").insert({
          event,
          path,
          utm_source: utmSource,
          utm_medium: utmMedium,
          utm_campaign: utmCampaign,
        });
        if (error) console.error("[events] insert failed:", error.message);
      } catch (e: any) {
        console.error("[events] insert threw:", e?.message || e);
      }
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
