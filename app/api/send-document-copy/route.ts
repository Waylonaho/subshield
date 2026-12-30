import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { esc, bounded, normalizeEmail, isoDateOrNull, rateLimited, clientIp, unsubscribeUrl } from "@/lib/emailSafety";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    if (rateLimited(`doccopy:${ip}`, 5, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many requests. Please wait a few minutes and try again." }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const email = normalizeEmail(body.email);
    if (!email) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (rateLimited(`doccopy-email:${email}`, 3, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many requests for this email. Please wait a few minutes." }, { status: 429 });
    }

    const documentType = bounded(body.documentType, 80) || "Document";
    const stateCodeRaw = bounded(body.stateCode, 2).toUpperCase();
    const stateCode = STATE_LIEN_RULES[stateCodeRaw] ? stateCodeRaw : "SC";
    const stateName = bounded(body.stateName, 80) || STATE_LIEN_RULES[stateCode]?.name || stateCode;
    const claimantName = bounded(body.claimantName, 120);
    const counterpartyName = bounded(body.counterpartyName, 120);
    const projectLocation = bounded(body.projectLocation, 160);
    const amountRaw = bounded(body.amount, 24);
    const amount = /^\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(amountRaw) ? amountRaw : "";
    const referenceDate = isoDateOrNull(body.referenceDate);
    const filingWindowDaysRaw = Number(body.filingWindowDays);
    const filingWindowDays =
      Number.isInteger(filingWindowDaysRaw) && filingWindowDaysRaw >= 0 && filingWindowDaysRaw <= 365
        ? filingWindowDaysRaw
        : null;

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      return NextResponse.json({ error: "Email delivery is not configured yet." }, { status: 500 });
    }

    let cutoffDateStr: string | null = null;
    if (referenceDate && filingWindowDays !== null) {
      const parts = referenceDate.split("-").map(Number);
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      d.setDate(d.getDate() + filingWindowDays);
      cutoffDateStr = d.toISOString().split("T")[0];
    }

    // Lead capture (service role). Errors are logged, not silently swallowed:
    // the email still sends, but the failure is visible in server logs.
    const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && supabaseServiceKey) {
      try {
        const supabase = createClient(supabaseUrl, supabaseServiceKey);
        const { error } = await supabase.from("lead_reminders").insert({
          email,
          document_type: documentType,
          state_code: stateCode,
          project_location: projectLocation || null,
          amount: amount || null,
          reference_date: referenceDate,
          estimated_cutoff_date: cutoffDateStr,
          utm_source: bounded(body.utm_source, 80) || null,
          utm_medium: bounded(body.utm_medium, 80) || null,
          utm_campaign: bounded(body.utm_campaign, 120) || null,
        });
        if (error) console.error("[send-document-copy] lead insert failed:", error.message);
      } catch (e: any) {
        console.error("[send-document-copy] lead insert threw:", e?.message || e);
      }
    }

    const subject = `Your ${stateName} ${documentType} Summary — SubShieldHQ`;
    const cutoffRow = cutoffDateStr
      ? `<tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #b91c1c;">Est. ${esc(stateCode)} Lien Cutoff:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #b91c1c;">${esc(cutoffDateStr)} (${filingWindowDays}-day window)</td></tr>`
      : "";

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <strong style="font-size: 18px;">Sub<span style="color: #f59e0b;">Shield</span>HQ</strong>
          <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Subcontractor Payment &amp; Lien Protection</p>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <h2 style="margin-top: 0; font-size: 18px;">${esc(documentType)} Summary (${esc(stateName || stateCode)})</h2>
          <p style="font-size: 14px; color: #334155;">Here is your saved project record from SubShieldHQ:</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 16px 0;">
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Claimant:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${esc(claimantName || "Not specified")}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">GC / Customer:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${esc(counterpartyName || "Not specified")}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Project Location:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${esc(projectLocation || "Not specified")}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Amount:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">$${esc(amount || "0.00")}</td></tr>
            ${cutoffRow}
          </table>
          <div style="background: #fffbeb; border: 1px solid #fcd34d; padding: 16px; border-radius: 6px; margin-top: 20px;">
            <strong style="font-size: 14px; color: #92400e;">Want Automated 14-Day, 7-Day &amp; 2-Day Countdown Alerts?</strong>
            <p style="font-size: 13px; color: #78350f; margin: 6px 0 12px;">
              Track up to 30 active jobs, unlock the AI GC Contract Red-Flag Scanner, and never lose retainage to a missed filing window.
            </p>
            <a href="https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00" style="display: inline-block; background: #f59e0b; color: #0f172a; font-weight: bold; text-decoration: none; padding: 10px 16px; border-radius: 6px; font-size: 13px;">
              Activate SubShield Pro ($19/mo) →
            </a>
          </div>
          <p style="font-size: 11px; color: #64748b; margin-top: 24px;">
            Questions? Reply directly to support@subshieldhq.com. Informational self-help record only; not legal advice.
            <br /><a href="${esc(unsubscribeUrl(email))}" style="color: #64748b; text-decoration: underline;">Unsubscribe from SubShieldHQ email</a>
          </p>
        </div>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "SubShieldHQ Alerts <alerts@subshieldhq.com>",
        reply_to: "support@subshieldhq.com",
        to: [email],
        subject,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      console.error("[send-document-copy] Resend rejected:", resendRes.status, errText.slice(0, 300));
      return NextResponse.json({ error: "Failed to send email. Please try again in a moment." }, { status: 502 });
    }

    return NextResponse.json({ ok: true, cutoffDate: cutoffDateStr });
  } catch (err) {
    console.error("[send-document-copy] unexpected:", err);
    return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
  }
}
