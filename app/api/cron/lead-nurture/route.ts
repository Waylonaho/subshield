import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { Resend } from "resend";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import { STRIPE_PRO_MONTHLY_URL, STRIPE_PRO_ANNUAL_URL } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseAdmin = createClient(
  normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);
const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = "SubShieldHQ <alerts@subshieldhq.com>";
const BASE = "https://www.subshieldhq.com";

function slugifyState(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function daysSince(iso: string): number {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return -1;
  return Math.floor((Date.now() - t) / (1000 * 60 * 60 * 24));
}

function riskTipForState(stateCode: string): string {
  const code = (stateCode || "SC").toUpperCase();
  const tips: Record<string, string> = {
    CA: "California trap: progress payments can be conditioned on a proper conditional waiver, but retainage and unbilled extras must be expressly preserved as exceptions — and California's statutory waiver forms must be used verbatim.",
    TX: "Texas trap: derivative claimants must send monthly notices on time. Missing one month's notice can cut off lien rights for that month's work even if the job is otherwise perfect.",
    FL: "Florida trap: your Notice to Owner must be served within 45 days of first furnishing (and before final payment). Miss that window and the lien clock never really starts in your favor.",
    SC: "South Carolina trap: you generally have 90 days from last furnishing to record your lien. Retainage disputes often surface after substantial completion — calendar the deadline from your last work, not from when the GC promises to pay.",
    NY: "New York trap: commercial liens run 8 months from last furnishing, but trust-fund diversion rules make diversion of construction funds a serious issue. Keep pay-app and waiver paperwork airtight.",
  };
  if (tips[code]) return tips[code];
  const rule = STATE_LIEN_RULES[code];
  if (rule) {
    return `${rule.name} trap: under ${rule.statutoryNoticeName}, the filing window is ${rule.lienFilingDays} days. Retainage is often released months after substantial completion — track the deadline from your last furnishing date, not from the GC's payment promise.`;
  }
  return "Common trap: signing an unconditional waiver (or a final waiver that doesn't except retainage) before the check clears can surrender the very leverage that gets retainage released. Use conditional waivers and list retainage as an exception until funds clear.";
}

function shell(inner: string): string {
  return `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
    <div style="background: #0f172a; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
      <strong style="font-size: 18px;">Sub<span style="color: #f59e0b;">Shield</span>HQ</strong>
      <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Subcontractor Payment &amp; Lien Protection</p>
    </div>
    <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
      ${inner}
      <p style="font-size: 11px; color: #64748b; margin-top: 24px;">
        Informational self-help only; not legal advice. Verify deadlines and forms against your state's statute and contract, ideally with construction counsel.
        Questions? Reply to support@subshieldhq.com.
      </p>
    </div>
  </div>`;
}

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Fetch recent leads (last 10 days) so Day 0/3/7 windows are covered.
  const since = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
  const { data: leads, error } = await supabaseAdmin
    .from("lead_reminders")
    .select("*")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!leads || leads.length === 0) {
    return NextResponse.json({ sent: 0, message: "No recent leads" });
  }

  let sentDay0 = 0;
  let sentDay3 = 0;
  let sentDay7 = 0;
  const seen = new Set<string>();

  for (const lead of leads) {
    const email = String(lead.email || "").toLowerCase().trim();
    if (!email.includes("@")) continue;
    const stateCode = String(lead.state_code || "SC").toUpperCase();
    const rule = STATE_LIEN_RULES[stateCode];
    const stateName = rule?.name || stateCode;
    const stateSlug = rule ? slugifyState(rule.name) : "south-carolina";
    const age = daysSince(String(lead.created_at || ""));
    if (age < 0) continue;

    // Day 7 upgrade pitch (check first so older leads get the final email)
    if (age >= 7) {
      const key = `d7:${lead.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const html = shell(`
        <h2 style="margin-top: 0;">Track every job's deadlines in one place</h2>
        <p style="font-size: 14px; color: #334155;">You generated a <strong>${lead.document_type || "document"}</strong> for ${stateName}${lead.project_location ? ` (${lead.project_location})` : ""}. The free tools handle one job at a time — <strong>SubShield Pro</strong> tracks up to <strong>30 active jobs</strong> with automated 14-day, 7-day, and 2-day alerts before preliminary-notice and lien cutoffs, plus the AI GC Subcontract Red-Flag Scanner.</p>
        <p style="font-size: 14px; color: #334155;"><a href="${STRIPE_PRO_MONTHLY_URL}" style="color: #d97706; font-weight: bold;">SubShield Pro — $19/month</a> &nbsp;·&nbsp; <a href="${STRIPE_PRO_ANNUAL_URL}" style="color: #d97706; font-weight: bold;">Annual — $179/year (save ~21%)</a></p>
        <p style="font-size: 13px; color: #64748b;">One missed filing window can forfeit 100% of your lien leverage on unpaid retainage. Put the countdown on autopilot.</p>
      `);
      const r = await resend.emails.send({
        from: FROM,
        to: email,
        subject: `Track up to 30 jobs — SubShield Pro ($19/mo or $179/yr)`,
        html,
      });
      if (!r.error) sentDay7++;
    } else if (age >= 3) {
      const key = `d3:${lead.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const html = shell(`
        <h2 style="margin-top: 0;">A ${stateName} contract trap worth checking before you sign</h2>
        <p style="font-size: 14px; color: #334155;">${riskTipForState(stateCode)}</p>
        <p style="font-size: 14px; color: #334155;">Paste one clause into the free checker and see what it flags in plain English: <a href="${BASE}/tools/pay-if-paid-checker" style="color: #d97706; font-weight: bold;">Pay-If-Paid Clause Checker →</a> For a full subcontract scan, Pro unlocks the <a href="${BASE}/tools/contract-red-flag-scanner" style="color: #d97706; font-weight: bold;">AI Contract Red-Flag Scanner</a>.</p>
      `);
      const r = await resend.emails.send({
        from: FROM,
        to: email,
        subject: `${stateName} pay-if-paid / retainage trap — free clause checker`,
        html,
      });
      if (!r.error) sentDay3++;
    } else if (age === 0) {
      const key = `d0:${lead.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cutoff = lead.estimated_cutoff_date
        ? `<p style="font-size: 14px; color: #334155;">Your estimated ${stateCode} lien cutoff from the generator: <strong>${lead.estimated_cutoff_date}</strong>. Double-check the trigger date and county recording rules before relying on it.</p>`
        : "";
      const html = shell(`
        <h2 style="margin-top: 0;">Your ${lead.document_type || "document"} record — ${stateName}</h2>
        <p style="font-size: 14px; color: #334155;">Thanks for using SubShieldHQ. Here is the ${stateCode} record we saved for you${lead.project_location ? ` — <strong>${lead.project_location}</strong>` : ""}${lead.amount ? ` · $${lead.amount}` : ""}:</p>
        ${cutoff}
        <p style="font-size: 14px; color: #334155;">Next step: review your state's deadline guide — <a href="${BASE}/lien-deadlines/${stateSlug}" style="color: #d97706; font-weight: bold;">${stateName} lien deadlines →</a> ${rule ? `( ${rule.lienFilingDays}-day filing window under ${rule.statutoryNoticeName} )` : ""}</p>
        <p style="font-size: 13px; color: #64748b;">Tip: always use a <em>conditional</em> waiver that excepts retainage and unbilled change orders until payment actually clears.</p>
      `);
      const r = await resend.emails.send({
        from: FROM,
        to: email,
        subject: `Your ${stateCode} document copy + ${stateName} deadline guide`,
        html,
      });
      if (!r.error) sentDay0++;
    }
  }

  return NextResponse.json({
    success: true,
    sentDay0,
    sentDay3,
    sentDay7,
    checked: leads.length,
  });
}
