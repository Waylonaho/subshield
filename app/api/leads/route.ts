import { NextResponse } from "next/server";
import { Resend } from "resend";
import { normalizeEmail, bounded, rateLimited, clientIp } from "@/lib/emailSafety";
import { STRIPE_PRO_MONTHLY_URL } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Lazy Resend client: constructor throws without a key at build-time collection.
let _resend: Resend | null = null;
function resendClient(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY || "re_placeholder_build_only");
  return _resend;
}

const GOOGLE_SHEET_COPY_URL =
  "https://docs.google.com/spreadsheets/d/1GQXyl4rZxR4d35F9_qIzY88m02GCoZ9K4pTNqPEEwGw/copy";

export async function POST(req: Request) {
  try {
    if (rateLimited(`leads:${clientIp(req)}`, 5, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many requests. Please wait a few minutes." }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    const email = normalizeEmail(body?.email);
    if (!email) {
      return NextResponse.json({ error: "Valid email required" }, { status: 400 });
    }
    if (rateLimited(`leads-email:${email}`, 3, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many requests for this email." }, { status: 429 });
    }

    // Optional UTM capture (bounded; stored by lead pipeline where present).
    const utm = {
      source: bounded(body?.utm_source, 80),
      medium: bounded(body?.utm_medium, 80),
      campaign: bounded(body?.utm_campaign, 120),
    };

    const alert = await resendClient().emails.send({
      from: "SubShield Leads <leads@subshieldhq.com>",
      to: process.env.MY_EMAIL || "waylonaho@gmail.com",
      subject: "New SubShieldHQ Contractor Lead",
      text: `A contractor just downloaded your SubShield Bid Estimator Template:\n\nEmail: ${email}\nUTM: ${utm.source || "-"} / ${utm.medium || "-"} / ${utm.campaign || "-"}`,
    });
    if (alert.error) {
      console.error("[leads] owner alert failed:", (alert.error as any).message || alert.error);
    }

    const delivery = await resendClient().emails.send({
      from: "SubShieldHQ <templates@subshieldhq.com>",
      to: email,
      subject: "Your Free Subcontractor Bid & Labor Burden Template",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="margin-top: 0; color: #0f172a;">Your SubShieldHQ Bid Estimator Template</h2>
          <p style="line-height: 1.6; color: #334155;">
            Thanks for downloading the SubShieldHQ Subcontractor Bid &amp; Labor Burden Estimator. Click the button below to save your own editable copy directly to Google Drive (or download as Excel):
          </p>
          <p style="margin: 24px 0;">
            <a href="${GOOGLE_SHEET_COPY_URL}"
               style="background:#f59e0b; color:#090d16; padding:14px 22px; font-weight:bold; text-decoration:none; border-radius:8px; display:inline-block;">
              Make Your Copy in Google Sheets →
            </a>
          </p>
          <p style="font-size: 13px; color: #64748b; line-height: 1.5;">
            <strong>What's inside:</strong><br/>
            • Tab 1: Executive Bid Summary &amp; Markup vs. Margin Check<br/>
            • Tab 2: True Labor Burden &amp; Crew Cost Calculator<br/>
            • Tab 3: Itemized Materials, Waste Factor &amp; Rentals Takeoff<br/>
            • Tab 4: Change Order Profit Protection Log
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <div style="background: #f8fafc; padding: 16px; border-radius: 8px;">
            <p style="margin: 0 0 8px 0; font-weight: bold; font-size: 14px; color: #0f172a;">
              Protecting Active Commercial Receivables?
            </p>
            <p style="margin: 0 0 12px 0; font-size: 13px; color: #475569; line-height: 1.5;">
              Never forfeit an unpaid invoice over a missed preliminary notice window. Track up to 30 jobs across all 50 states with automated email statutory alarms.
            </p>
            <a href="${STRIPE_PRO_MONTHLY_URL}" style="color: #d97706; font-weight: bold; font-size: 13px; text-decoration: none;">
              Activate SubShield Pro Alerts ($19/mo) →
            </a>
          </div>
          <p style="font-size: 11px; color: #64748b; margin-top: 16px;">
            Informational self-help only; not legal advice. Reply to support@subshieldhq.com with questions.
          </p>
        </div>
      `,
    });
    if (delivery.error) {
      console.error("[leads] template delivery failed:", (delivery.error as any).message || delivery.error);
      return NextResponse.json({ error: "Failed to send" }, { status: 502 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[leads] unexpected:", error);
    return NextResponse.json({ error: "Failed to send" }, { status: 500 });
  }
}
