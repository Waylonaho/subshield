import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      email,
      documentType,
      stateCode,
      stateName,
      claimantName,
      counterpartyName,
      projectLocation,
      amount,
      referenceDate,
      filingWindowDays,
    } = body;

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      return NextResponse.json(
        { error: "Email delivery is not configured yet." },
        { status: 500 }
      );
    }

    // Calculate estimated statutory cutoff if a reference date was provided
    let cutoffDateStr: string | null = null;
    if (referenceDate && filingWindowDays) {
      const parts = String(referenceDate).split("-").map(Number);
      if (parts.length === 3 && !parts.some(isNaN)) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        d.setDate(d.getDate() + Number(filingWindowDays));
        cutoffDateStr = d.toISOString().split("T")[0];
      }
    }

    // Best-effort lead capture in Supabase (optional table: lead_reminders)
    const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const supabaseServiceKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseServiceKey) {
      try {
        const supabase = createClient(supabaseUrl, supabaseServiceKey);
        await supabase.from("lead_reminders").insert({
          email: email.trim().toLowerCase(),
          document_type: documentType || "Document",
          state_code: stateCode || "SC",
          project_location: projectLocation || null,
          amount: amount || null,
          reference_date: referenceDate || null,
          estimated_cutoff_date: cutoffDateStr,
        });
      } catch {
        // Ignore if lead_reminders table hasn't been created yet
      }
    }

    const subject = `Your ${stateName || stateCode} ${documentType} Summary — SubShieldHQ`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <strong style="font-size: 18px;">Sub<span style="color: #f59e0b;">Shield</span>HQ</strong>
          <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Subcontractor Payment &amp; Lien Protection</p>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <h2 style="margin-top: 0; font-size: 18px;">${documentType} Summary (${stateName || stateCode})</h2>
          <p style="font-size: 14px; color: #334155;">Here is your saved project record from SubShieldHQ:</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 16px 0;">
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Claimant:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${claimantName || "Not specified"}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">GC / Customer:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${counterpartyName || "Not specified"}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Project Location:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${projectLocation || "Not specified"}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Amount:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">$${amount || "0.00"}</td></tr>
            ${
              cutoffDateStr
                ? `<tr><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #b91c1c;">Est. ${stateCode} Lien Cutoff:</td><td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #b91c1c;">${cutoffDateStr} (${filingWindowDays}-day window)</td></tr>`
                : ""
            }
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
        to: [email.trim()],
        subject,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      return NextResponse.json(
        { error: `Failed to send email: ${errText}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, cutoffDate: cutoffDateStr });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected server error" },
      { status: 500 }
    );
  }
}
