"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import type { User } from "@supabase/supabase-js";
import { track } from "@/lib/track";
import SiteHeader from "@/components/SiteHeader";

const STRIPE_PRO_URL = "https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00";
const STRIPE_PRO_ANNUAL_URL = "https://buy.stripe.com/28EcN54xH2oBddy3pL2VG03";

interface TrackedProject {
  id: string;
  project_name: string;
  state_code: string;
  first_work_date: string | null;
  last_work_date: string;
  prelim_deadline: string | null;
  lien_deadline: string;
}

function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ProDashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [magicLinkSent, setMagicLinkSent] = useState(false);

  const [isPro, setIsPro] = useState(false);
  const [planLabel, setPlanLabel] = useState<string | null>(null);
  const [subStatus, setSubStatus] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [projects, setProjects] = useState<TrackedProject[]>([]);
  const [savingProject, setSavingProject] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);

  // New Project Form
  const [projectName, setProjectName] = useState("");
  const [stateCode, setStateCode] = useState("SC");
  const [firstWorkDate, setFirstWorkDate] = useState("");
  const [lastWorkDate, setLastWorkDate] = useState("");

  const sortedStates = useMemo(
    () =>
      Object.values(STATE_LIEN_RULES).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    []
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoadingAuth(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user?.email) return;

    const loadAccountData = async () => {
      // Mirror the server entitlement policy: subscriptions status, with
      // profiles as a secondary signal. past_due/canceled are never Pro.
      const [{ data: sub }, { data: profile }] = await Promise.all([
        supabase
          .from("subscriptions")
          .select("status")
          .eq("email", user.email!.toLowerCase())
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("is_pro, subscription_status, plan")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

      const subStatusVal = (sub?.status || "").toLowerCase();
      const profStatus = ((profile as any)?.subscription_status || "").toLowerCase();
      const entitled =
        subStatusVal === "active" || subStatusVal === "trialing" ||
        (((profile as any)?.is_pro === true) && (profStatus === "active" || profStatus === "trialing"));
      setIsPro(entitled);
      setSubStatus(subStatusVal || profStatus || null);
      setPlanLabel(((profile as any)?.plan as string) || null);

      const { data: userProjects } = await supabase
        .from("projects")
        .select("*")
        .eq("user_id", user.id)
        .order("lien_deadline", { ascending: true });

      if (userProjects) setProjects(userProjects);
    };

    loadAccountData();
  }, [user]);

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithOtp({
      email: loginEmail.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) {
      alert(error.message);
    } else {
      setMagicLinkSent(true);
      track("magic_link_sent");
    }
  };

  const handleManageBilling = async () => {
    setOpeningPortal(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        alert("Session expired. Please sign in again.");
        setOpeningPortal(false);
        return;
      }

      const res = await fetch("/api/billing/portal", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        alert(data.error || "Could not open billing portal.");
        setOpeningPortal(false);
        return;
      }

      track("portal_opened");
      window.location.href = data.url;
    } catch {
      alert("Network error opening billing portal. Please try again.");
      setOpeningPortal(false);
    }
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!user || !user.email) return;
    // Server/RLS enforces this too (see supabase/migrations); check here for instant feedback.
    if (!isPro) {
      setFormError("Free Preview accounts cannot save tracked jobs. Activate Pro to save up to 30 jobs with automated alerts — or keep using the free calculators and generators without an account.");
      return;
    }
    if (projects.length >= 30) {
      setFormError("Pro accounts support up to 30 active projects. Remove a finished job to add another.");
      return;
    }
    const cleanName = projectName.trim().replace(/\s+/g, " ").slice(0, 120);
    if (!cleanName) {
      setFormError("Enter a project or GC name so your alerts are recognizable.");
      return;
    }
    if (firstWorkDate && lastWorkDate && firstWorkDate > lastWorkDate) {
      setFormError("First work date cannot be after the last work date. Check the dates and try again.");
      return;
    }

    const rule = STATE_LIEN_RULES[stateCode];
    if (!rule || !lastWorkDate) return;

    let prelimStr: string | null = null;
    if (rule.preliminaryNoticeDays) {
      const baseStr =
        rule.noticeTrigger === "last_furnishing" ? lastWorkDate : firstWorkDate;
      const baseDate = parseLocalDate(baseStr);
      if (baseDate) {
        baseDate.setDate(baseDate.getDate() + rule.preliminaryNoticeDays);
        prelimStr = formatIsoDate(baseDate);
      }
    }

    const lastDateObj = parseLocalDate(lastWorkDate);
    if (!lastDateObj) return;
    lastDateObj.setDate(lastDateObj.getDate() + rule.lienFilingDays);
    const lienStr = formatIsoDate(lastDateObj);

    setSavingProject(true);
    // Server enforces Pro + 30-project limit (lib/entitlement + DB trigger).
    // Deadlines are recomputed server-side; prelimStr/lienStr above remain
    // only as instant client-side feedback values.
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token || ""}`,
      },
      body: JSON.stringify({
        project_name: cleanName,
        state_code: stateCode,
        first_work_date: firstWorkDate || null,
        last_work_date: lastWorkDate,
      }),
    }).catch(() => null);
    const payload: any = res ? await res.json().catch(() => null) : null;
    const data = payload?.project || null;
    const error = !res ? { message: "Network error saving this job. Please try again." }
      : !res.ok ? { message: payload?.error || "Could not save this job. Please try again." }
      : null;

    setSavingProject(false);
    if (error) {
      setFormError(error.message);
    } else if (data) {
      setProjects((prev) =>
        [...prev, data].sort((a, b) =>
          a.lien_deadline.localeCompare(b.lien_deadline)
        )
      );
      setProjectName("");
      setFirstWorkDate("");
      setLastWorkDate("");
    }
  };

  const handleDeleteProject = async (id: string) => {
    const { error } = await supabase.from("projects").delete().eq("id", id).eq("user_id", user!.id);
    setPendingDeleteId(null);
    if (error) {
      alert(`Could not remove job: ${error.message}`);
      return;
    }
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const daysRemaining = (dateStr: string) => {
    const target = parseLocalDate(dateStr);
    if (!target) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading SubShield Pro Dashboard...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <SiteHeader proHref="/dashboard" proLabel={user ? "Sign Out" : "Member Login"} showProButton={false} />
      {user && (
        <div className="max-w-6xl mx-auto px-4 pt-3 flex items-center gap-2 text-xs">
          <button type="button" onClick={() => supabase.auth.signOut()} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer">Sign Out</button>
          {isPro && (
            <button type="button" onClick={handleManageBilling} disabled={openingPortal} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-semibold cursor-pointer disabled:opacity-50">
              {openingPortal ? "Opening..." : "Manage Billing / Cancel"}
            </button>
          )}
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 py-12 flex-1 w-full">
        {!user ? (
          <div className="max-w-md mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-5">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-500">
              SubShield Pro Member Portal
            </span>
            <h1 className="text-2xl font-extrabold text-white">
              Sign In to Your Project Tracker
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Enter the email address you used at Stripe checkout. We&apos;ll send an instant 1-click sign-in link—no password required. Paid with a different email? Sign in with the checkout email so Pro activates automatically — if you used another email, contact support@subshieldhq.com and we will link them.
            </p>

            {magicLinkSent ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
                ✓ Sign-in link sent to <strong>{loginEmail}</strong>. Check your inbox and tap the link to open your dashboard.
              </div>
            ) : (
              <form onSubmit={handleSendMagicLink} className="space-y-4">
                <input
                  type="email"
                  required
                  placeholder="you@yourcompany.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition cursor-pointer"
                >
                  Send 1-Click Login Link
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Subscription Status Banner */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold text-white">
                    Active Lien Deadline Tracker
                  </h1>
                  {isPro ? (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      PRO ACTIVE{planLabel === "pro_annual" ? " — ANNUAL" : planLabel === "pro_monthly" ? " — MONTHLY" : ""} ({projects.length}/30 Jobs)
                    </span>
                  ) : subStatus === "past_due" ? (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      PAYMENT PAST DUE — UPDATE BILLING TO RESTORE PRO
                    </span>
                  ) : (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      FREE PREVIEW
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Signed in as {user.email} • Automated countdown warnings fire 14, 7, and 2 days before statutory cutoffs.
                  {isPro && projects.length === 0 ? " First step: add your first job below and confirm this email is the one you want alerts sent to." : ""}
                  {subStatus === "past_due" ? " Your last payment failed, so Pro features are paused. Use Manage Subscription to update your card — access restores automatically once payment succeeds." : ""}
                </p>
              </div>

              {isPro ? (
                <button
                  type="button"
                  onClick={handleManageBilling}
                  disabled={openingPortal}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs transition shrink-0 cursor-pointer"
                >
                  {openingPortal ? "Opening Portal..." : "Manage Subscription →"}
                </button>
              ) : (
                <div className="flex flex-col gap-2 shrink-0">
                  <a
                    href={STRIPE_PRO_URL}
                    className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition text-center"
                  >
                    Activate Automated Alerts ($19/mo)
                  </a>
                  <a
                    href={STRIPE_PRO_ANNUAL_URL}
                    className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold text-[11px] uppercase tracking-wider transition text-center"
                  >
                    Annual $179/yr — Save ~21%
                  </a>
                </div>
              )}
            </div>

            {/* Add New Job Form */}
            <form
              onSubmit={handleAddProject}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h2 className="text-sm font-bold uppercase tracking-wider text-amber-400">
                  + Track New Commercial Project
                </h2>
                <span className="text-[11px] text-slate-500">
                  Informational reminders only • Always verify county recording rules
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Project / GC Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Oakridge Medical"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">State</label>
                  <select
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {sortedStates.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">First Work Date</label>
                  <input
                    type="date"
                    value={firstWorkDate}
                    onChange={(e) => setFirstWorkDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Last / Est. Completion Date</label>
                  <input
                    type="date"
                    required
                    value={lastWorkDate}
                    onChange={(e) => setLastWorkDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
              {formError && (
                <div role="alert" className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs leading-relaxed">
                  {formError}
                </div>
              )}
              <button
                type="submit"
                disabled={savingProject || !isPro}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
              >
                {savingProject ? "Saving..." : isPro ? "Add Job & Calculate Deadlines" : "Activate Pro to Save Tracked Jobs"}
              </button>
            </form>

            {/* Tracked Jobs List */}
            <div className="space-y-3">
              {projects.length === 0 ? (
                <div className="text-center py-12 bg-slate-900/40 border border-slate-800 rounded-2xl text-sm text-slate-400">
                  No active jobs tracked yet. Add your first project above to start monitoring statutory deadlines.
                </div>
              ) : (
                projects.map((job) => {
                  const lienDaysLeft = daysRemaining(job.lien_deadline);
                  const isUrgent = lienDaysLeft >= 0 && lienDaysLeft <= 14;
                  return (
                    <div
                      key={job.id}
                      className={`bg-slate-900 border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        isUrgent ? "border-rose-500/50" : "border-slate-800"
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white text-base">
                            {job.project_name}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-amber-400 font-semibold">
                            {job.state_code}
                          </span>
                          {isUrgent && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              URGENT CUTOFF
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-4 text-xs text-slate-400 mt-1.5">
                          <span>
                            Preliminary Notice:{" "}
                            <strong className="text-slate-200">
                              {job.prelim_deadline || "Not Required"}
                            </strong>
                          </span>
                          <span>
                            Final Lien Cutoff:{" "}
                            <strong className="text-rose-400">
                              {job.lien_deadline}
                            </strong>{" "}
                            ({lienDaysLeft >= 0 ? `${lienDaysLeft} days left` : "Expired"})
                          </span>
                        </div>
                      </div>

                      {pendingDeleteId === job.id ? (
                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <span className="text-[11px] text-slate-400">Remove this job?</span>
                          <button type="button" onClick={() => handleDeleteProject(job.id)} className="text-xs px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold cursor-pointer">Yes, remove</button>
                          <button type="button" onClick={() => setPendingDeleteId(null)} className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer">Keep</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(job.id)}
                          className="text-xs text-slate-500 hover:text-rose-400 transition self-end sm:self-center cursor-pointer shrink-0"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
