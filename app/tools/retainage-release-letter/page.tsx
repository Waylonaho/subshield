"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import AffiliateGearSection from "@/components/AffiliateGearSection";
import PartnerAffiliateCards from "@/components/PartnerAffiliateCards";
import { STRIPE_PRO_MONTHLY_URL, STRIPE_PRO_ANNUAL_URL } from "@/lib/billing";

function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
function parseMoney(s: string): number {
  const n = Number(String(s).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
function addDays(iso: string, days: number): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().split("T")[0];
}

export default function RetainageReleaseLetterPage() {
  const [companyName, setCompanyName] = useState("");
  const [gcName, setGcName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [contractAmount, setContractAmount] = useState("250000");
  const [retainagePercent, setRetainagePercent] = useState("10");
  const [retainageHeld, setRetainageHeld] = useState("");
  const [substantialCompletion, setSubstantialCompletion] = useState("");
  const [stateCode, setStateCode] = useState("SC");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const states = Object.values(STATE_LIEN_RULES).sort((a, b) => a.name.localeCompare(b.name));
  const selectedState = STATE_LIEN_RULES[stateCode] || states[0];

  const contractNum = parseMoney(contractAmount);
  const pct = Math.min(100, Math.max(0, parseMoney(retainagePercent)));
  const computedHeld = (contractNum * pct) / 100;
  const heldNum = retainageHeld.trim() ? parseMoney(retainageHeld) : computedHeld;
  const lienCutoff = substantialCompletion ? addDays(substantialCompletion, selectedState.lienFilingDays) : "";

  const checklist = useMemo(
    () => [
      "Confirm substantial completion / final acceptance in writing (punch-list sign-off).",
      "Reconcile the final pay application: contract + approved change orders − prior payments − retainage held.",
      "Attach the conditional final waiver that expressly excepts retainage until funds clear.",
      "Send the release request by a trackable method (email + certified mail) and keep the receipt.",
      `Calendar the ${selectedState.code} lien cutoff (${selectedState.lienFilingDays} days from last furnishing/completion) — retainage disputes often outlive it.`,
      "Follow up on a schedule (e.g., 7 / 14 / 30 days) and document every promise to pay.",
    ],
    [selectedState]
  );

  const handlePrint = () => {
    if (!legalAccepted) {
      alert("Please check the self-help acknowledgment before printing or saving your PDF.");
      return;
    }
    window.print();
  };

  const handleEmailCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailStatus(null);
    if (!recipientEmail.includes("@")) {
      setEmailStatus({ ok: false, msg: "Enter a valid email address." });
      return;
    }
    setSendingEmail(true);
    try {
      const res = await fetch("/api/send-document-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: recipientEmail,
          documentType: "Retainage Release Request Letter",
          stateCode: selectedState.code,
          stateName: selectedState.name,
          claimantName: companyName,
          counterpartyName: gcName,
          projectLocation: projectName,
          amount: String(heldNum.toFixed(2)),
          referenceDate: substantialCompletion,
          filingWindowDays: selectedState.lienFilingDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEmailStatus({ ok: false, msg: data.error || "Could not send email." });
      } else {
        setEmailStatus({
          ok: true,
          msg: data.cutoffDate
            ? `Sent! Your estimated ${selectedState.code} lien cutoff (${data.cutoffDate}) is in your email.`
            : "Sent! Check your inbox for your saved record.",
        });
        setRecipientEmail("");
      }
    } catch {
      setEmailStatus({ ok: false, msg: "Network error sending email." });
    } finally {
      setSendingEmail(false);
    }
  };

  const inputCls =
    "w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500";
  const labelCls = "block text-xs font-semibold text-slate-300 uppercase mb-1.5";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50 print:hidden">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/tools" className="text-slate-300 hover:text-white transition hidden sm:inline">All Tools</Link>
            <Link href="/lien-deadlines" className="text-slate-300 hover:text-white transition hidden md:inline">State Deadlines</Link>
            <Link href="/" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold transition">← Home</Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 flex-1 w-full space-y-8">
        <div className="print:hidden space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">Closeout &amp; Retainage</span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Retainage Release Letter Generator</h1>
          <p className="text-slate-400 text-sm max-w-3xl">
            Free retainage release request letter for subcontractors — with the amount held calculated for you and a closeout checklist. Educational template only; not legal advice.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 print:hidden">
            <div><label className={labelCls}>Your Company Name</label><input className={inputCls} placeholder="e.g. Palmetto Concrete LLC" value={companyName} onChange={(e) => setCompanyName(e.target.value)} /></div>
            <div><label className={labelCls}>General Contractor / Customer</label><input className={inputCls} placeholder="e.g. Summit General Contractors" value={gcName} onChange={(e) => setGcName(e.target.value)} /></div>
            <div><label className={labelCls}>Property Owner (optional)</label><input className={inputCls} placeholder="e.g. Main Street Retail Holdings LLC" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></div>
            <div><label className={labelCls}>Project Name &amp; Location</label><input className={inputCls} placeholder="e.g. 450 Commerce Blvd, Greenville, SC" value={projectName} onChange={(e) => setProjectName(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Contract Amount ($)</label><input className={inputCls} value={contractAmount} onChange={(e) => setContractAmount(e.target.value)} /></div>
              <div><label className={labelCls}>Retainage % Held</label><input className={inputCls} value={retainagePercent} onChange={(e) => setRetainagePercent(e.target.value)} /></div>
            </div>
            <div>
              <label className={labelCls}>Retainage Actually Held ($) — leave blank to calculate</label>
              <input className={inputCls} placeholder={money(computedHeld)} value={retainageHeld} onChange={(e) => setRetainageHeld(e.target.value)} />
              <p className="text-[11px] text-slate-500 mt-1">Calculated: {money(computedHeld)} ({pct}% of {money(contractNum)}). Amount requested below: <strong className="text-amber-400">{money(heldNum)}</strong></p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Project State</label>
                <select className={inputCls} value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
                  {states.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
                </select>
              </div>
              <div><label className={labelCls}>Substantial Completion</label><input type="date" className={inputCls} value={substantialCompletion} onChange={(e) => setSubstantialCompletion(e.target.value)} /></div>
            </div>
            {lienCutoff ? (
              <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg p-3">
                Estimated {selectedState.code} lien cutoff: <strong>{lienCutoff}</strong> ({selectedState.lienFilingDays} days). Verify the trigger date under {selectedState.statutoryNoticeName}.
              </p>
            ) : null}

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={legalAccepted} onChange={(e) => setLegalAccepted(e.target.checked)} className="mt-0.5 accent-amber-500" />
              <span>I acknowledge SubShieldHQ is a self-help software tool, not a law firm, and I am responsible for verifying contract terms and state law before sending.</span>
            </label>
            <button type="button" onClick={handlePrint} disabled={!legalAccepted} className={`w-full py-3 rounded-lg font-bold text-sm transition ${legalAccepted ? "bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer" : "bg-slate-800 text-slate-500 cursor-not-allowed"}`}>
              Print / Save Letter as PDF
            </button>

            <form onSubmit={handleEmailCopy} className="pt-4 border-t border-slate-800 space-y-2.5">
              <label className="block text-xs font-bold text-slate-200">Email Me a Record + {selectedState.code} Cutoff Date (Free)</label>
              <div className="flex gap-2">
                <input type="email" required placeholder="you@company.com" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500" />
                <button type="submit" disabled={sendingEmail} className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50">{sendingEmail ? "Sending..." : "Email Copy"}</button>
              </div>
              {emailStatus ? <p className={`text-xs ${emailStatus.ok ? "text-emerald-400" : "text-rose-400"}`}>{emailStatus.msg}</p> : null}
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white text-slate-900 rounded-xl p-8 sm:p-10 shadow-xl font-serif text-sm leading-relaxed space-y-5">
              <div className="text-center border-b-2 border-slate-900 pb-4">
                <h2 className="text-lg font-bold tracking-wide uppercase">Retainage Release Request</h2>
                <p className="text-xs text-slate-600 mt-1">{companyName || "[Your Company Name]"} · {projectName || "[Project Name & Location]"}</p>
              </div>
              <p>Dear {gcName || "[General Contractor]"},</p>
              <p>
                Our subcontract for <strong>{projectName || "[Project]"}</strong> (contract amount {money(contractNum)}) has reached substantial completion on <strong>{substantialCompletion || "[date]"}</strong>. Retainage of {pct}% was withheld, totaling <strong>{money(heldNum)}</strong>.
              </p>
              <p>
                Please release the retained amount of <strong>{money(heldNum)}</strong> within the payment period stated in our subcontract, together with any final payment reconciliation for approved change orders. We will promptly provide a conditional final waiver expressly excepting retainage until the funds clear, plus any closeout documents your team requires (final affidavit, consent of surety if applicable, and updated schedule of values).
              </p>
              <p>
                If any portion is being withheld, please identify the specific basis and amount in writing so we can cure any deficiency. Please confirm receipt and the expected release date.
              </p>
              <p>Thank you for closing this job out promptly.</p>
              <div className="pt-6 grid grid-cols-2 gap-8 text-xs">
                <div><div className="border-b border-slate-900 h-8"></div><p className="mt-1 font-bold">{companyName || "Authorized Signature"}</p><p className="text-slate-600">Date</p></div>
                <div><div className="border-b border-slate-900 h-8"></div><p className="mt-1 font-bold">{ownerName || "[Owner, if applicable]"}</p><p className="text-slate-600">Acknowledged (optional)</p></div>
              </div>
              <div className="pt-4 border-t border-slate-200 text-[10px] text-slate-500 font-sans">
                Self-help template generated via SubShieldHQ. Informational resource only; does not constitute legal advice. Review against your subcontract and {selectedState.name} law before sending.
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3 print:hidden">
              <h3 className="text-sm font-extrabold text-white">Closeout Checklist — {selectedState.name} ({selectedState.code})</h3>
              <ul className="space-y-2">
                {checklist.map((item) => (
                  <li key={item} className="flex gap-2.5 text-xs sm:text-sm text-slate-300">
                    <span className="text-amber-400 font-bold">✓</span><span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500">
                State guide: <Link href={`/lien-deadlines/${selectedState.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} className="text-amber-400 hover:underline">{selectedState.name} lien deadlines →</Link>
              </p>
            </div>

            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/40 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 print:hidden">
              <div className="space-y-1.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">SubShield Pro • $19/mo or $179/yr</span>
                <h2 className="text-base font-extrabold text-white">Save This Job — Calendar the Cutoff Before Retainage Is at Risk</h2>
                <p className="text-xs text-slate-300 leading-relaxed">Pro saves the job and tracks retainage + lien deadlines with automated 14-day, 7-day, and 2-day alerts across up to 30 active jobs.</p>
              </div>
              <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
                <a href={STRIPE_PRO_MONTHLY_URL} className="px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider text-center transition">Activate Pro ($19/mo) →</a>
                <a href={STRIPE_PRO_ANNUAL_URL} className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-bold text-xs uppercase tracking-wider text-center transition">Annual $179/yr — Save ~21%</a>
              </div>
            </div>
          </div>
        </div>

        <AffiliateGearSection context="lien_office" />
        <PartnerAffiliateCards />
      </main>
      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500 print:hidden">
        <p>© {new Date().getFullYear()} SubShieldHQ. Informational tools only; not legal advice.</p>
      </footer>
    </div>
  );
}
