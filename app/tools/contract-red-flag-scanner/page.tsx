"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import { track } from "@/lib/track";
import SiteHeader from "@/components/SiteHeader";

const STRIPE_PRO_URL = "https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00";

interface RedFlagItem {
  title: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  explanation: string;
  suggestedCounterLanguage: string;
}

interface ScanResult {
  overallRisk: "HIGH" | "MEDIUM" | "LOW";
  summary: string;
  redFlags: RedFlagItem[];
}

export default function ContractRedFlagScannerPage() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [stateName, setStateName] = useState<string>("South Carolina");
  const [contractText, setContractText] = useState<string>("");
  const [scanning, setScanning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  const states = Object.values(STATE_LIEN_RULES).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAccessToken(data.session?.access_token ?? null);
      setCheckingAuth(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setAccessToken(session?.access_token ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setScanResult(null);

    // Refresh the session immediately before submitting so long-lived tabs
    // do not fail with a stale token.
    const { data: { session } } = await supabase.auth.getSession();
    const freshToken = session?.access_token ?? accessToken;
    setAccessToken(freshToken);
    if (!freshToken) {
      setErrorMsg("Please sign in to your SubShield Pro account first.");
      return;
    }

    setScanning(true);
    try {
      const res = await fetch("/api/analyze-contract", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${freshToken}`,
        },
        body: JSON.stringify({ contractText, stateName }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to analyze contract clause.");
        track("scanner_denied", { status: res.status });
      } else {
        setScanResult(data.result);
        track("scanner_run", { risk: data.result?.overallRisk || "" });
      }
    } catch {
      setErrorMsg("Network error while scanning contract.");
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <SiteHeader proHref="/dashboard" proLabel="Pro Dashboard" />

      <main className="max-w-5xl mx-auto px-4 py-10 flex-1 w-full space-y-8">
        <div className="space-y-2">
          <span className="inline-block text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
            SubShield Pro Exclusive AI Tool
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
            GC Subcontract Red-Flag Scanner
          </h1>
          <p className="text-slate-400 text-sm max-w-3xl leading-relaxed">
            Paste payment, delay, change-order, or indemnification clauses from a General Contractor&apos;s subcontract to spot Pay-if-Paid traps, lien-waiver forfeitures, and suggested redline counter-language in seconds.
          </p>
        </div>

        {/* Locked State Banner for Non-Logged-In Visitors */}
        {!checkingAuth && !accessToken && (
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/40 border border-amber-500/40 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <h2 className="text-lg font-extrabold text-white">
                🔒 Locked to Active SubShield Pro Members
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                Sign in to your Pro account to scan subcontract clauses (hourly fair-use limits apply), or activate SubShield Pro ($19/mo) for automated 30-job lien alerts plus AI contract red-flag analysis.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/dashboard"
                className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold text-xs uppercase tracking-wider transition"
              >
                Member Login
              </Link>
              <a
                href={STRIPE_PRO_URL}
                className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider transition"
              >
                Unlock Pro ($19/mo) →
              </a>
            </div>
          </div>
        )}

        <form
          onSubmit={handleAnalyze}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
                Project State
              </label>
              <select
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {states.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Paste Subcontract Clause(s)
            </label>
            <p className="text-[11px] leading-relaxed text-amber-200/90 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-2 mb-2">
              Privacy check before you paste: your text is sent to Google Gemini to generate this analysis and is not stored by SubShieldHQ as a scan record. Do not paste privileged, confidential, or personal information unless you have confirmed the active service tier is appropriate for that data. Output is informational only — not legal advice. Have a construction attorney review any clause or redline before you rely on it.
            </p>
            <textarea
              rows={8}
              value={contractText}
              onChange={(e) => setContractText(e.target.value)}
              placeholder="Paste payment terms, retainage language, change order notice deadlines, delay clauses, or indemnification sections here..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {errorMsg && (
            <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
              <span>{errorMsg}</span>
              <a
                href={STRIPE_PRO_URL}
                className="px-3 py-1.5 rounded bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Upgrade to Pro →
              </a>
            </div>
          )}

          <button
            type="submit"
            disabled={scanning || !accessToken}
            className={`px-6 py-3 rounded-lg font-extrabold text-sm transition ${
              accessToken
                ? "bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
                : "bg-slate-800 text-slate-500 cursor-not-allowed"
            }`}
          >
            {scanning ? "Scanning Clause for Traps..." : "Scan Subcontract Clause"}
          </button>
        </form>

        {scanResult && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-bold">
                  AI Risk Assessment
                </span>
                <h2 className="text-xl font-extrabold text-white mt-0.5">
                  Overall Clause Risk: {scanResult.overallRisk}
                </h2>
              </div>
              <span
                className={`text-xs font-extrabold px-3 py-1 rounded-full border ${
                  scanResult.overallRisk === "HIGH"
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    : scanResult.overallRisk === "MEDIUM"
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                }`}
              >
                {scanResult.overallRisk} RISK
              </span>
            </div>

            <p className="text-sm text-slate-200 leading-relaxed">{scanResult.summary}</p>

            <div className="space-y-4">
              {scanResult.redFlags?.map((flag, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-amber-400">{flag.title}</h3>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {flag.severity}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {flag.explanation}
                  </p>
                  <div className="p-3.5 rounded-lg bg-emerald-950/25 border border-emerald-500/30 text-xs text-emerald-200 space-y-1">
                    <div className="font-bold uppercase tracking-wider text-emerald-400">
                      Suggested Redline Counter-Language:
                    </div>
                    <p className="font-mono leading-relaxed">{flag.suggestedCounterLanguage}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SubShieldHQ. Informational contract analysis only; not legal advice. Consult a licensed construction attorney before executing commercial agreements.
      </footer>
    </div>
  );
}
