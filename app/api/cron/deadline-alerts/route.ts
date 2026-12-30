import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { Resend } from "resend";
import { esc, unsubscribeUrl } from "@/lib/emailSafety";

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

// Lazy Resend client: constructor throws without a key at build-time collection.
let _resend: Resend | null = null;
function resendClient(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY || "re_placeholder_build_only");
  return _resend;
}

function diffDaysFromToday(isoDateStr: string): number {
  const [y, m, d] = isoDateStr.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function todayIso(): string {
  const t = new Date();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  return `${t.getFullYear()}-${m}-${d}`;
}

async function isSuppressed(email: string): Promise<boolean> {
  const { data } = await supabaseAdmin()
    .from("email_suppressions")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  return !!data;
}

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: activeSubs, error: subErr } = await supabaseAdmin()
    .from("subscriptions")
    .select("email")
    .eq("status", "active");

  if (subErr) {
    return NextResponse.json({ error: subErr.message }, { status: 500 });
  }
  if (!activeSubs || activeSubs.length === 0) {
    return NextResponse.json({ sent: 0, message: "No active subscribers" });
  }

  const proEmails = new Set(activeSubs.map((s: any) => String(s.email).toLowerCase()));

  const { data: projects, error: projErr } = await supabaseAdmin().from("projects").select("*");
  if (projErr) {
    return NextResponse.json({ error: projErr.message }, { status: 500 });
  }
  if (!projects) {
    return NextResponse.json({ sent: 0 });
  }

  // Catch-up windows: an alert is due when days-left is exactly 14/7/2, OR when
  // a prior exact-day run was missed (deadline in 13..8 -> send 14d overdue catch-up,
  // 6..3 -> 7d catch-up, 1..0 -> 2d catch-up). The durable ledger keyed by
  // (project, kind, window, local_date) guarantees exactly-once per window per day.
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
  const localDate = todayIso();

  const trySend = async (args: {
    projectId: string;
    kind: "prelim" | "lien";
    window: number;
    to: string;
    subject: string;
    text: string;
  }) => {
    const uniqueKey = `project:${args.projectId}:${args.kind}:${args.window}:${localDate}`;
    if (await isSuppressed(args.to)) return;
    const { error: claimErr } = await supabaseAdmin().from("email_sends").insert({
      unique_key: uniqueKey,
      kind: "deadline",
      project_id: args.projectId,
      recipient: args.to,
      sequence_step: `${args.kind}-${args.window}d`,
      status: "pending",
    });
    if (claimErr) {
      if ((claimErr as any).code === "23505") {
        skippedDuplicates++;
        return;
      }
      failures++;
      console.error(`[deadline-alerts] claim failed ${uniqueKey}:`, claimErr.message);
      return;
    }
    const r = await resendClient().emails.send({
      from: "SubShield Alerts <alerts@subshieldhq.com>",
      to: args.to,
      subject: args.subject,
      text: `${args.text}\n\nUnsubscribe from SubShieldHQ email: ${unsubscribeUrl(args.to)}`,
    });
    if (r.error) {
      failures++;
      console.error(`[deadline-alerts] send failed ${uniqueKey}:`, (r.error as any).message || r.error);
      await supabaseAdmin().from("email_sends").delete().eq("unique_key", uniqueKey);
      return;
    }
    await supabaseAdmin()
      .from("email_sends")
      .update({ status: "sent", resend_message_id: (r.data as any)?.id ?? null, sent_at: new Date().toISOString() })
      .eq("unique_key", uniqueKey);
    emailsSent++;
  };

  for (const job of projects) {
    const recipient = String(job.user_email || "").toLowerCase();
    if (!recipient || !proEmails.has(recipient)) continue;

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
  }

  return NextResponse.json({ success: true, emailsSent, failures, skippedDuplicates });
}
