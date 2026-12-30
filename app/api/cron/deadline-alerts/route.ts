import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { esc, unsubscribeUrl, unsubscribeConfigured } from "@/lib/emailSafety";
import { getEntitlement } from "@/lib/entitlement";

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

function diffDaysFromToday(isoDateStr: string): number {
  const [y, m, d] = isoDateStr.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * FAIL CLOSED suppression check: any lookup error means "stop — do not send".
 * Returns true only when the address is positively NOT suppressed.
 */
async function isSafeToSend(email: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from("email_suppressions")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  if (error) {
    console.error(`[deadline-alerts] suppression lookup failed for ${email}; NOT sending:`, error.message);
    return false;
  }
  return !data;
}

const STALE_PENDING_MS = 60 * 60 * 1000; // reclaim crashed pending claims after 1h

type ClaimOutcome = "send" | "skip" | "error";

/**
 * Durable claim for one reminder window. The dedupe key is window-based
 * (project + deadline kind + window bucket) with NO run date, so catch-up
 * runs can never repeat the same reminder on successive days.
 * - new key            -> insert pending, we send
 * - existing sent      -> skip (already delivered)
 * - existing pending   -> skip unless stale (>1h, crashed), then reclaim
 * - existing failed    -> retry: flip back to pending and send
 * Rows are NEVER deleted; failures stay visible in the ledger.
 */
async function claimSend(uniqueKey: string, projectId: string, recipient: string, step: string): Promise<ClaimOutcome> {
  const { error } = await supabaseAdmin().from("email_sends").insert({
    unique_key: uniqueKey,
    kind: "deadline",
    project_id: projectId,
    recipient,
    sequence_step: step,
    status: "pending",
  });
  if (!error) return "send";
  if ((error as any).code !== "23505") {
    console.error(`[deadline-alerts] claim insert failed ${uniqueKey}:`, error.message);
    return "error";
  }
  const { data: row, error: readErr } = await supabaseAdmin()
    .from("email_sends")
    .select("status, created_at")
    .eq("unique_key", uniqueKey)
    .maybeSingle();
  if (readErr || !row) {
    console.error(`[deadline-alerts] claim row unreadable ${uniqueKey}; NOT sending`);
    return "error";
  }
  if (row.status === "sent") return "skip";
  if (row.status === "failed") {
    const { data: upd, error: updErr } = await supabaseAdmin()
      .from("email_sends")
      .update({ status: "pending", error: null })
      .eq("unique_key", uniqueKey)
      .eq("status", "failed")
      .select("unique_key");
    if (updErr) return "error";
    return upd && upd.length > 0 ? "send" : "skip";
  }
  // pending: only reclaim if stale (crashed mid-send). Resend Idempotency-Key
  // (set to uniqueKey at send time) makes the reclaim safe against duplicates.
  const age = Date.now() - new Date(row.created_at).getTime();
  if (age > STALE_PENDING_MS) {
    const { data: upd, error: updErr } = await supabaseAdmin()
      .from("email_sends")
      .update({ status: "pending", error: null })
      .eq("unique_key", uniqueKey)
      .eq("status", "pending")
      .lt("created_at", new Date(Date.now() - STALE_PENDING_MS).toISOString())
      .select("unique_key");
    if (updErr) return "error";
    return upd && upd.length > 0 ? "send" : "skip";
  }
  return "skip";
}

async function markSend(uniqueKey: string, status: "sent" | "failed", resendId: string | null, errMsg: string | null) {
  const { error } = await supabaseAdmin()
    .from("email_sends")
    .update({
      status,
      resend_message_id: resendId,
      error: errMsg,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    })
    .eq("unique_key", uniqueKey);
  if (error) {
    // Loud, never silent: the row stays pending and is reclaimable later;
    // the provider Idempotency-Key prevents a duplicate delivery.
    console.error(`[deadline-alerts] ledger ${status} update failed ${uniqueKey}:`, error.message);
  }
}

/**
 * Send via raw Resend API with Idempotency-Key = ledger unique_key.
 * If a response is lost ambiguously, the retry carries the same key and
 * Resend dedupes provider-side instead of delivering twice.
 */
async function sendViaResend(to: string, subject: string, text: string, idempotencyKey: string): Promise<{ id: string | null; error: string | null }> {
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
      body: JSON.stringify({ from: "SubShield Alerts <alerts@subshieldhq.com>", to: [to], subject, text }),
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
    console.error("[deadline-alerts] unsubscribe secret not configured; refusing to run");
    return NextResponse.json({ error: "Email configuration missing" }, { status: 500 });
  }

  const { data: projects, error: projErr } = await supabaseAdmin().from("projects").select("*");
  if (projErr) {
    return NextResponse.json({ error: projErr.message }, { status: 500 });
  }
  if (!projects || projects.length === 0) {
    return NextResponse.json({ sent: 0, message: "No tracked projects" });
  }

  // Catch-up windows: an alert is due when days-left is exactly 14/7/2, OR
  // when a prior exact-day run was missed (13..8 -> 14d catch-up, 6..3 -> 7d,
  // 1..0 -> 2d). Window-based dedupe keys make each window fire at most once.
  const WINDOWS = [14, 7, 2];
  const dueWindow = (daysLeft: number): number | null => {
    if (WINDOWS.includes(daysLeft)) return daysLeft;
    if (daysLeft >= 8 && daysLeft <= 13) return 14;
    if (daysLeft >= 3 && daysLeft <= 6) return 7;
    if (daysLeft >= 0 && daysLeft <= 1) return 2;
    return null;
  };

  let emailsSent = 0;
  let failures = 0;
  let skippedDuplicates = 0;
  let skippedNotPro = 0;
  let skippedSuppressed = 0;
  const entitlementCache = new Map<string, boolean>();

  const isProUser = async (userId: string, email: string): Promise<boolean> => {
    const key = userId || email;
    if (entitlementCache.has(key)) return entitlementCache.get(key)!;
    // Single shared entitlement helper; fails closed on any DB error.
    const ent = await getEntitlement(supabaseAdmin(), { userId: userId || null, email: email || null });
    entitlementCache.set(key, ent.isPro);
    return ent.isPro;
  };

  const trySend = async (args: {
    projectId: string;
    kind: "prelim" | "lien";
    window: number;
    to: string;
    subject: string;
    text: string;
  }) => {
    // Window-based key: NO run date. One reminder per project/kind/window, ever.
    const uniqueKey = `project:${args.projectId}:${args.kind}:${args.window}d`;
    const step = `${args.kind}-${args.window}d`;
    try {
      if (!(await isSafeToSend(args.to))) {
        // Either suppressed or lookup failed (fail closed). Distinguish in logs only.
        skippedSuppressed++;
        return;
      }
      const claim = await claimSend(uniqueKey, args.projectId, args.to, step);
      if (claim === "skip") { skippedDuplicates++; return; }
      if (claim === "error") { failures++; return; }

      const unsub = unsubscribeUrl(args.to); // throws if unconfigured (checked above)
      const r = await sendViaResend(
        args.to,
        args.subject,
        `${args.text}\n\nUnsubscribe from SubShieldHQ email: ${unsub}`,
        uniqueKey
      );
      if (r.error) {
        failures++;
        console.error(`[deadline-alerts] send failed ${uniqueKey}:`, r.error);
        await markSend(uniqueKey, "failed", null, r.error.slice(0, 500)); // durable; retried next run
        return;
      }
      await markSend(uniqueKey, "sent", r.id, null);
      emailsSent++;
    } catch (e: any) {
      // One bad item must never abort the whole run or strand the claim:
      // record the failure durably when we own a pending row.
      failures++;
      console.error(`[deadline-alerts] item failed ${uniqueKey}:`, e?.message || e);
      try { await markSend(uniqueKey, "failed", null, String(e?.message || e).slice(0, 500)); } catch {}
    }
  };

  for (const job of projects) {
    try {
      const recipient = String(job.user_email || "").toLowerCase();
      if (!recipient) continue;
      if (!(await isProUser(String(job.user_id || ""), recipient))) { skippedNotPro++; continue; }

      if (job.prelim_deadline) {
        const days = diffDaysFromToday(job.prelim_deadline);
        const win = dueWindow(days);
        if (win !== null) {
          await trySend({
            projectId: job.id,
            kind: "prelim",
            window: win,
            to: recipient,
            subject: `${win}-Day Warning: ${job.state_code} Preliminary Notice Due (${job.project_name})`,
            text: `Statutory Alert for ${esc(job.project_name)} (${esc(job.state_code)}):\n\nYour Preliminary Notice deadline is in ${days} days (${job.prelim_deadline}).\n\nDeliver your notice via USPS Certified Mail before this cutoff expires to preserve your mechanics lien rights.\n\nManage your jobs: https://www.subshieldhq.com/dashboard`,
          });
        }
      }

      if (job.lien_deadline) {
        const days = diffDaysFromToday(job.lien_deadline);
        const win = dueWindow(days);
        if (win !== null) {
          await trySend({
            projectId: job.id,
            kind: "lien",
            window: win,
            to: recipient,
            subject: `${win}-Day Cutoff: ${job.state_code} Mechanics Lien Deadline (${job.project_name})`,
            text: `CRITICAL STATUTORY CUTOFF for ${esc(job.project_name)} (${esc(job.state_code)}):\n\nYour final deadline to record a Mechanics Lien is in ${days} days (${job.lien_deadline}).\n\nGenerate a Notice of Intent to Lien immediately: https://www.subshieldhq.com/tools/notice-of-intent-to-lien\nManage your dashboard: https://www.subshieldhq.com/dashboard`,
          });
        }
      }
    } catch (e: any) {
      failures++;
      console.error(`[deadline-alerts] project ${job.id} failed:`, e?.message || e);
    }
  }

  return NextResponse.json({ success: true, emailsSent, failures, skippedDuplicates, skippedNotPro, skippedSuppressed });
}
