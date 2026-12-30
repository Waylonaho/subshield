import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import { STRIPE_PRO_MONTHLY_URL, STRIPE_PRO_ANNUAL_URL } from "@/lib/billing";
import { esc, unsubscribeUrl, unsubscribeConfigured } from "@/lib/emailSafety";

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

function shell(inner: string, email: string): string {
  const unsub = unsubscribeUrl(email); // throws if unconfigured; caller fails closed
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
        <br /><a href="${esc(unsub)}" style="color: #64748b; text-decoration: underline;">Unsubscribe from SubShieldHQ email</a>
      </p>
    </div>
  </div>`;
}

/** FAIL CLOSED: any lookup error means do-not-send. */
async function isSafeToSend(email: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from("email_suppressions")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  if (error) {
    console.error(`[lead-nurture] suppression lookup failed for ${email}; NOT sending:`, error.message);
    return false;
  }
  return !data;
}

const STALE_PENDING_MS = 60 * 60 * 1000;
type ClaimOutcome = "send" | "skip" | "error";

/**
 * Durable claim per (lead, step). Rows are NEVER deleted:
 * - new key -> pending, we send
 * - sent    -> skip forever
 * - failed  -> retry (flip to pending), failure history preserved until success overwrites it
 * - pending -> skip unless stale (>1h crashed), then reclaim; the Resend
 *              Idempotency-Key (= unique_key) makes reclaim duplicate-safe.
 */
async function claimSend(uniqueKey: string, recipient: string, leadId: string | null, step: string): Promise<ClaimOutcome> {
  const { error } = await supabaseAdmin().from("email_sends").insert({
    unique_key: uniqueKey,
    kind: "nurture",
    lead_id: leadId,
    recipient,
    sequence_step: step,
    status: "pending",
  });
  if (!error) return "send";
  if ((error as any).code !== "23505") throw new Error(`email_sends claim failed: ${error.message}`);
  const { data: row, error: readErr } = await supabaseAdmin()
    .from("email_sends")
    .select("status, created_at")
    .eq("unique_key", uniqueKey)
    .maybeSingle();
  if (readErr || !row) throw new Error("email_sends claim row unreadable; refusing to send");
  if (row.status === "sent") return "skip";
  if (row.status === "failed") {
    const { data: upd, error: updErr } = await supabaseAdmin()
      .from("email_sends")
      .update({ status: "pending" })
      .eq("unique_key", uniqueKey)
      .eq("status", "failed")
      .select("unique_key");
    if (updErr) throw new Error(`email_sends retry-claim failed: ${updErr.message}`);
    return upd && upd.length > 0 ? "send" : "skip";
  }
  const age = Date.now() - new Date(row.created_at).getTime();
  if (age > STALE_PENDING_MS) {
    const { data: upd, error: updErr } = await supabaseAdmin()
      .from("email_sends")
      .update({ status: "pending" })
      .eq("unique_key", uniqueKey)
      .eq("status", "pending")
      .lt("created_at", new Date(Date.now() - STALE_PENDING_MS).toISOString())
      .select("unique_key");
    if (updErr) throw new Error(`email_sends stale-reclaim failed: ${updErr.message}`);
    return upd && upd.length > 0 ? "send" : "skip";
  }
  return "skip";
}

async function finishSend(uniqueKey: string, status: "sent" | "failed", resendId: string | null, errMsg: string | null) {
  const { error } = await supabaseAdmin()
    .from("email_sends")
    .update({
      status,
      resend_message_id: resendId,
      error: errMsg,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    })
    .eq("unique_key", uniqueKey);
  if (error) console.error(`[lead-nurture] ledger ${status} update failed ${uniqueKey}:`, error.message);
}

/** Raw Resend send with Idempotency-Key = ledger key (ambiguous-response safe). */
async function sendViaResend(to: string, subject: string, html: string, idempotencyKey: string): Promise<{ id: string | null; error: string | null }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { id: null, error: "RESEND_API_KEY is not configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ from: FROM, to: [to], subject, html }),
    });
    const body: any = await res.json().catch(() => null);
    if (!res.ok) return { id: null, error: `Resend HTTP ${res.status}: ${body?.message || body?.name || "send rejected"}` };
    return { id: body?.id ?? null, error: null };
  } catch (e: any) {
    return { id: null, error: `Resend request threw: ${e?.message || String(e)}` };
  }
}

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!unsubscribeConfigured()) {
    console.error("[lead-nurture] unsubscribe secret not configured; refusing to run");
    return NextResponse.json({ error: "Email configuration missing" }, { status: 500 });
  }

  // Wider lookback with durable ledger: each step sends exactly once, ever.
  // Day 0 window: age 0-2 (catch-up if Day 0 run missed), Day 3: age 3-6, Day 7: age >=7 (cap 30d).
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: leads, error } = await supabaseAdmin()
    .from("lead_reminders")
    .select("*")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!leads || leads.length === 0) {
    return NextResponse.json({ sent: 0, message: "No recent leads" });
  }

  let sentDay0 = 0;
  let sentDay3 = 0;
  let sentDay7 = 0;
  let suppressed = 0;
  let failures = 0;

  for (const lead of leads) {
    const email = String(lead.email || "").toLowerCase().trim();
    if (!email.includes("@")) continue;
    if (lead.unsubscribed_at) continue;
    const stateCode = String(lead.state_code || "SC").toUpperCase();
    const rule = STATE_LIEN_RULES[stateCode];
    const stateName = rule?.name || stateCode;
    const stateSlug = rule ? slugifyState(rule.name) : "south-carolina";
    const age = daysSince(String(lead.created_at || ""));
    if (age < 0 || age > 30) continue;

    const step = age >= 7 ? "day7" : age >= 3 ? "day3" : "day0";
    const uniqueKey = `lead:${lead.id}:${step}`;

    try {
      if (!(await isSafeToSend(email))) {
        suppressed++; // suppressed OR lookup failed (fail closed); never sends
        continue;
      }
      const claim = await claimSend(uniqueKey, email, lead.id, step);
      if (claim === "skip") continue; // already sent/claimed — never duplicate
      if (claim === "error") { failures++; continue; }

      let html = "";
      let subject = "";
      if (step === "day7") {
        subject = `Track up to 30 jobs — SubShield Pro ($19/mo or $179/yr)`;
        html = shell(`
        <h2 style="margin-top: 0;">Track every job's deadlines in one place</h2>
        <p style="font-size: 14px; color: #334155;">You generated a <strong>${esc(lead.document_type || "document")}</strong> for ${esc(stateName)}${lead.project_location ? ` (${esc(lead.project_location)})` : ""}. The free tools handle one job at a time — <strong>SubShield Pro</strong> tracks up to <strong>30 active jobs</strong> with automated 14-day, 7-day, and 2-day alerts before preliminary-notice and lien cutoffs, plus the AI GC Subcontract Red-Flag Scanner.</p>
        <p style="font-size: 14px; color: #334155;"><a href="${STRIPE_PRO_MONTHLY_URL}" style="color: #d97706; font-weight: bold;">SubShield Pro — $19/month</a> &nbsp;·&nbsp; <a href="${STRIPE_PRO_ANNUAL_URL}" style="color: #d97706; font-weight: bold;">Annual — $179/year (save ~21%)</a></p>
        <p style="font-size: 13px; color: #64748b;">One missed filing window can forfeit 100% of your lien leverage on unpaid retainage. Put the countdown on autopilot.</p>
      `, email);
      } else if (step === "day3") {
        subject = `${stateName} pay-if-paid / retainage trap — free clause checker`;
        html = shell(`
        <h2 style="margin-top: 0;">A ${esc(stateName)} contract trap worth checking before you sign</h2>
        <p style="font-size: 14px; color: #334155;">${esc(riskTipForState(stateCode))}</p>
        <p style="font-size: 14px; color: #334155;">Paste one clause into the free checker and see what it flags in plain English: <a href="${BASE}/tools/pay-if-paid-checker" style="color: #d97706; font-weight: bold;">Pay-If-Paid Clause Checker →</a> For a full subcontract scan, Pro unlocks the <a href="${BASE}/tools/contract-red-flag-scanner" style="color: #d97706; font-weight: bold;">AI Contract Red-Flag Scanner</a>.</p>
      `, email);
      } else {
        subject = `Your ${stateCode} document copy + ${stateName} deadline guide`;
        const cutoff = lead.estimated_cutoff_date
          ? `<p style="font-size: 14px; color: #334155;">Your estimated ${esc(stateCode)} lien cutoff from the generator: <strong>${esc(lead.estimated_cutoff_date)}</strong>. Double-check the trigger date and county recording rules before relying on it.</p>`
          : "";
        html = shell(`
        <h2 style="margin-top: 0;">Your ${esc(lead.document_type || "document")} record — ${esc(stateName)}</h2>
        <p style="font-size: 14px; color: #334155;">Thanks for using SubShieldHQ. Here is the ${esc(stateCode)} record we saved for you${lead.project_location ? ` — <strong>${esc(lead.project_location)}</strong>` : ""}${lead.amount ? ` · $${esc(lead.amount)}` : ""}:</p>
        ${cutoff}
        <p style="font-size: 14px; color: #334155;">Next step: review your state's deadline guide — <a href="${BASE}/lien-deadlines/${stateSlug}" style="color: #d97706; font-weight: bold;">${esc(stateName)} lien deadlines →</a> ${rule ? `( ${rule.lienFilingDays}-day filing window under ${esc(rule.statutoryNoticeName)} )` : ""}</p>
        <p style="font-size: 13px; color: #64748b;">Tip: always use a <em>conditional</em> waiver that excepts retainage and unbilled change orders until payment actually clears.</p>
      `, email);
      }

      const r = await sendViaResend(email, subject, html, uniqueKey);
      if (r.error) {
        failures++;
        // DURABLE failure: row stays with status=failed + error. Next run retries
        // the same key (provider Idempotency-Key makes the retry duplicate-safe).
        await finishSend(uniqueKey, "failed", null, r.error.slice(0, 500));
      } else {
        await finishSend(uniqueKey, "sent", r.id, null);
        if (step === "day7") sentDay7++;
        else if (step === "day3") sentDay3++;
        else sentDay0++;
      }
    } catch (e: any) {
      failures++;
      console.error(`[lead-nurture] lead ${lead.id} step ${step} failed:`, e?.message || e);
      // Record durably when we own a pending claim; never delete the row.
      try { await finishSend(uniqueKey, "failed", null, String(e?.message || e).slice(0, 500)); } catch {}
    }
  }

  return NextResponse.json({
    success: true,
    sentDay0,
    sentDay3,
    sentDay7,
    suppressed,
    failures,
    checked: leads.length,
  });
}
