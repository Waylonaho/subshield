import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
import { getEntitlement, countUserProjects, MAX_ACTIVE_PROJECTS } from "@/lib/entitlement";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import { bounded, isoDateOrNull } from "@/lib/emailSafety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side project creation. This is the enforcement point for the
 * Pro + 30-active-project rules: the dashboard's client checks are only
 * instant feedback. A database trigger (see supabase/migrations) provides
 * defense-in-depth for direct writes.
 */
export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized. Please log in again." }, { status: 401 });
  }

  const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("[projects] server Supabase configuration missing");
    return NextResponse.json({ error: "Server configuration missing." }, { status: 500 });
  }
  const admin = createClient(supabaseUrl, serviceKey);

  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);
  if (authError || !user?.email) {
    return NextResponse.json({ error: "Invalid or expired session. Please sign in again." }, { status: 401 });
  }

  // FAIL-CLOSED entitlement via the single shared helper.
  const ent = await getEntitlement(admin, { userId: user.id, email: user.email });
  if (!ent.isPro) {
    return NextResponse.json(
      { error: "SubShield Pro is required to save tracked jobs. Activate Pro to track up to 30 jobs with automated alerts." },
      { status: 403 }
    );
  }

  let existingCount: number;
  try {
    existingCount = await countUserProjects(admin, user.id);
  } catch (e: any) {
    console.error("[projects] count failed; denying:", e?.message || e);
    return NextResponse.json({ error: "Could not verify your project count. Please try again." }, { status: 500 });
  }
  if (existingCount >= MAX_ACTIVE_PROJECTS) {
    return NextResponse.json(
      { error: `Pro accounts support up to ${MAX_ACTIVE_PROJECTS} active projects. Remove a finished job to add another.` },
      { status: 409 }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const projectName = bounded(body.project_name, 120);
  if (!projectName) {
    return NextResponse.json({ error: "Enter a project or GC name so your alerts are recognizable." }, { status: 400 });
  }
  const stateCode = bounded(body.state_code, 2).toUpperCase();
  const rule = STATE_LIEN_RULES[stateCode];
  if (!rule) {
    return NextResponse.json({ error: "Choose a valid project state." }, { status: 400 });
  }
  const lastWorkDate = isoDateOrNull(body.last_work_date);
  if (!lastWorkDate) {
    return NextResponse.json({ error: "Enter the last work date so we can calculate your lien cutoff." }, { status: 400 });
  }
  const firstWorkDate = isoDateOrNull(body.first_work_date);
  if (firstWorkDate && firstWorkDate > lastWorkDate) {
    return NextResponse.json({ error: "First work date cannot be after the last work date. Check the dates and try again." }, { status: 400 });
  }

  // Deadlines are computed server-side from the state rules (never trusted
  // from the client), so alerts always match the current statutory table.
  const parseLocal = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

  let prelimStr: string | null = null;
  if (rule.preliminaryNoticeDays) {
    const baseStr = rule.noticeTrigger === "last_furnishing" ? lastWorkDate : firstWorkDate;
    if (baseStr) {
      const base = parseLocal(baseStr);
      base.setDate(base.getDate() + rule.preliminaryNoticeDays);
      prelimStr = fmt(base);
    }
  }
  const lienDate = parseLocal(lastWorkDate);
  lienDate.setDate(lienDate.getDate() + rule.lienFilingDays);
  const lienStr = fmt(lienDate);

  const { data, error } = await admin
    .from("projects")
    .insert({
      user_id: user.id,
      user_email: user.email.toLowerCase(),
      project_name: projectName,
      state_code: stateCode,
      first_work_date: firstWorkDate,
      last_work_date: lastWorkDate,
      prelim_deadline: prelimStr,
      lien_deadline: lienStr,
    })
    .select()
    .single();

  if (error) {
    // Trigger-raised limit errors surface here too (defense in depth).
    console.error("[projects] insert failed:", error.message);
    if (error.message.includes("30") || error.message.includes("limit") || error.message.includes("Pro")) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not save this job. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ project: data }, { status: 201 });
}
