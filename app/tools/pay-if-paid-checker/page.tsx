"use client";

import { useState } from "react";
import Link from "next/link";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import AffiliateGearSection from "@/components/AffiliateGearSection";
import PartnerAffiliateCards from "@/components/PartnerAffiliateCards";
import { STRIPE_PRO_MONTHLY_URL, STRIPE_PRO_ANNUAL_URL } from "@/lib/billing";

type Flag = { level: "HIGH" | "MEDIUM" | "LOW"; title: string; why: string; fix: string };

function analyzeClause(text: string): { risk: string; summary: string; flags: Flag[] } {
  const t = text.toLowerCase();
  const flags: Flag[] = [];

  const has = (...terms: string[]) => terms.some((term) => t.includes(term));

  if (has("pay if paid", "pay-if-paid", "paid by owner", "when, and only when", "only when paid", "contingent upon payment", "condition precedent")) {
    flags.push({
      level: "HIGH",
      title: "Pay-if-paid (contingent payment) language",
      why: "This wording can make your right to be paid depend on the owner paying the GC — shifting owner-payment risk onto you. Courts enforce it in some states and reject it in others, and the exact words matter enormously.",
      fix: "Ask to replace it with pay-when-paid timing language (a reasonable-time promise, not a condition) plus a long-stop payment date. Have construction counsel review before signing.",
    });
  }
  if (has("pay when paid", "within a reasonable time", "after receipt of payment")) {
    flags.push({
      level: "MEDIUM",
      title: "Pay-when-paid timing language",
      why: "Pay-when-paid usually only sets timing, but without a deadline the GC can stretch payment indefinitely while claiming the owner hasn't paid.",
      fix: "Pin down a number of days after your pay app and an outside (long-stop) date by which you are paid regardless of owner status.",
    });
  }
  if (has("retainage", "retention", "withhold")) {
    flags.push({
      level: "MEDIUM",
      title: "Retainage withholding",
      why: "Retainage protects the GC/owner, but the clause should state the percentage, the release trigger (substantial completion? final acceptance?), and a release deadline. Vague retainage becomes months-long interest-free financing.",
      fix: "Specify %, release event, and days-to-release. Except retainage on every waiver until funds clear.",
    });
  }
  if (has("waiv", "release of lien", "waiver of lien")) {
    flags.push({
      level: "HIGH",
      title: "Waiver / release language",
      why: "Advance or unconditional waiver language can surrender lien and bond rights before you are paid. A final waiver that doesn't except retainage and unbilled extras is especially dangerous.",
      fix: "Use conditional waivers tied to cleared funds, list exceptions (retainage, unbilled change orders, unpaid prior draws), and never sign unconditional forms before the check clears.",
    });
  }
  if (has("indemnif", "hold harmless")) {
    flags.push({
      level: "HIGH",
      title: "Indemnification / hold harmless",
      why: "Broad-form indemnity can make you pay for the GC's or owner's negligence. Many states void indemnity for the indemnitee's own sole negligence, but the clause still needs review.",
      fix: "Limit indemnity to claims caused by your work, add comparative-fault language, and confirm your insurance program matches what you promised.",
    });
  }
  if (has("no damages for delay", "no delay damages", "consequential")) {
    flags.push({
      level: "MEDIUM",
      title: "No-damages-for-delay / consequential damages bar",
      why: "You may absorb extended-overhead and acceleration costs caused by owner/GC delays with no recovery path stated in the clause.",
      fix: "Carve out delays caused by the GC/owner, require written notice of delay events, and price the risk if the bar stays.",
    });
  }
  if (has("change order", "extra work", "written authorization")) {
    flags.push({
      level: "MEDIUM",
      title: "Change-order notice trap",
      why: "Short notice windows (e.g., 7–14 days) and 'no written authorization, no pay' rules are enforced often. Verbal direction without paperwork is the classic unpaid-extra trap.",
      fix: "Calendar the notice window on day one, confirm direction in writing same-day, and log every extra with cost backup.",
    });
  }
  if (has("termination for convenience", "terminate for convenience")) {
    flags.push({
      level: "MEDIUM",
      title: "Termination for convenience",
      why: "Convenience termination usually limits recovery to work performed plus demobilization — lost profit on unperformed work is typically excluded.",
      fix: "Confirm demobilization and restocking are covered, and keep cost records current so recovery is provable.",
    });
  }
  if (has("liquidated damages", "per day", "per calendar day")) {
    flags.push({
      level: "MEDIUM",
      title: "Liquidated damages",
      why: "LDs flow downhill to subs in the prime contract, sometimes without the sub controlling the schedule. Check the rate, cap, and whose delay triggers them.",
      fix: "Cap your LD exposure, tie it to your scope's delay only, and require notice before LDs are assessed.",
    });
  }
  if (has("prompt payment", "late payment", "interest")) {
    flags.push({
      level: "LOW",
      title: "Payment-timing protections present",
      why: "Prompt-payment or interest language is a positive signal — but check whether it actually applies to your tier and whether it has teeth (automatic interest vs. discretionary).",
      fix: "Confirm the days-to-pay, interest rate, and that the clause covers retainage release as well as progress payments.",
    });
  }

  const risk =
    flags.some((f) => f.level === "HIGH") ? "HIGH" : flags.some((f) => f.level === "MEDIUM") ? "MEDIUM" : flags.length ? "LOW–MEDIUM" : "NO CLEAR FLAGS";
  const summary =
    flags.length === 0
      ? "No common trap phrases were detected in the text provided. That does not mean the clause is safe — paste the full payment, retainage, waiver, and change-order sections for a complete picture."
      : `Detected ${flags.length} item(s) worth a closer look. The highest-risk items are listed first. This free check covers one clause; Pro's AI scanner reviews the full subcontract.`;
  return { risk, summary, flags };
}

export default function PayIfPaidCheckerPage() {
  const [clause, setClause] = useState(
    "Contractor shall pay Subcontractor within sixty (60) days after receipt of payment from Owner for each Application for Payment. Payment is expressly conditioned upon Contractor's receipt of payment from Owner. Contractor shall withhold ten percent (10%) retainage until substantial completion and final acceptance. Subcontractor waives any lien rights arising from this work."
  );
  const [stateCode, setStateCode] = useState("SC");
  const [result, setResult] = useState<ReturnType<typeof analyzeClause> | null>(null);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const states = Object.values(STATE_LIEN_RULES).sort((a, b) => a.name.localeCompare(b.name));
  const selectedState = STATE_LIEN_RULES[stateCode] || states[0];

  const handleCheck = () => {
    if (clause.trim().length < 30) {
      alert("Please paste at least one full clause (minimum 30 characters).");
      return;
    }
    setResult(analyzeClause(clause));
  };

  const handleEmailCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailStatus(null);
    if (!recipientEmail.includes("@")) { setEmailStatus({ ok: false, msg: "Enter a valid email address." }); return; }
    setSendingEmail(true);
    try {
      const res = await fetch("/api/send-document-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: recipientEmail,
          documentType: "Pay-If-Paid Clause Check",
          stateCode: selectedState.code,
          stateName: selectedState.name,
          claimantName: "",
          counterpartyName: "",
          projectLocation: "",
          amount: "0.00",
          referenceDate: "",
          filingWindowDays: selectedState.lienFilingDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) setEmailStatus({ ok: false, msg: data.error || "Could not send email." });
      else { setEmailStatus({ ok: true, msg: "Sent! Check your inbox for your saved record and deadline guide." }); setRecipientEmail(""); }
    } catch { setEmailStatus({ ok: false, msg: "Network error sending email." }); }
    finally { setSendingEmail(false); }
  };

  const levelCls = (l: string) =>
    l === "HIGH" ? "bg-rose-500/15 text-rose-300 border-rose-500/40" :
    l === "MEDIUM" ? "bg-amber-500/15 text-amber-300 border-amber-500/40" :
    "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50 print:hidden">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">Sub<span className="text-amber-500">Shield</span>HQ</Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/tools/contract-red-flag-scanner" className="text-slate-300 hover:text-white transition hidden sm:inline">Full AI Scanner (Pro)</Link>
            <Link href="/tools" className="text-slate-300 hover:text-white transition hidden md:inline">All Tools</Link>
            <Link href="/" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold transition">← Home</Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-10 flex-1 w-full space-y-8">
        <div className="space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">Contract Risk Check — Free</span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Pay-If-Paid Clause Checker</h1>
          <p className="text-slate-400 text-sm max-w-3xl">
            Paste one payment clause from a subcontract and instantly flag pay-if-paid traps, retainage terms, waiver language, and other red flags in plain English. Educational only — not legal advice.
          </p>
        </div>

        <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-4 text-amber-200 text-xs sm:text-sm">
          <strong>Pay-if-paid vs. pay-when-paid matters:</strong> “when paid” usually sets timing; “if paid” / “conditioned on receipt” can make payment contingent on the owner paying the GC. Enforceability varies sharply by state — have construction counsel review before you sign.
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Project State</label>
            <select value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="w-full sm:w-72 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
              {states.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Paste the payment / retainage clause</label>
            <textarea rows={7} value={clause} onChange={(e) => setClause(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-3 text-sm text-white focus:outline-none focus:border-amber-500" placeholder="Paste one subcontract paragraph here…" />
          </div>
          <button type="button" onClick={handleCheck} className="w-full sm:w-auto px-8 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm transition">
            Check This Clause Free →
          </button>
          <p className="text-[11px] text-slate-500">Runs instantly in your browser on the text you paste. For a full-subcontract AI scan with suggested redline language, use the Pro scanner below.</p>
        </div>

        {result ? (
          <section className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-2">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Overall risk:</span>
                <span className={`inline-block text-xs font-extrabold px-3 py-1 rounded-full border ${levelCls(result.risk.startsWith("HIGH") ? "HIGH" : result.risk.startsWith("MEDIUM") ? "MEDIUM" : "LOW")}`}>{result.risk}</span>
                <span className="text-xs text-slate-500">{selectedState.name} ({selectedState.code}) · {selectedState.lienFilingDays}-day lien window</span>
              </div>
              <p className="text-sm text-slate-300">{result.summary}</p>
            </div>
            {result.flags.map((f) => (
              <article key={f.title} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${levelCls(f.level)}`}>{f.level}</span>
                  <h3 className="text-sm font-bold text-white">{f.title}</h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed"><strong className="text-white">Why it matters:</strong> {f.why}</p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed"><strong className="text-amber-400">Practical move:</strong> {f.fix}</p>
              </article>
            ))}
          </section>
        ) : null}

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-extrabold text-white">Email Me This Check + My {selectedState.code} Deadline Guide (Free)</h3>
          <form onSubmit={handleEmailCopy} className="flex flex-col sm:flex-row gap-2">
            <input type="email" required placeholder="you@company.com" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500" />
            <button type="submit" disabled={sendingEmail} className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-bold text-xs transition disabled:opacity-50">{sendingEmail ? "Sending..." : "Email My Copy"}</button>
          </form>
          {emailStatus ? <p className={`text-xs ${emailStatus.ok ? "text-emerald-400" : "text-rose-400"}`}>{emailStatus.msg}</p> : null}
        </div>

        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/40 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">Go Deeper with Pro • $19/mo or $179/yr</span>
            <h2 className="text-base font-extrabold text-white">Scan the Full Subcontract with the AI Red-Flag Scanner</h2>
            <p className="text-xs text-slate-300 leading-relaxed">Pro reviews the whole agreement, suggests counter-language, saves jobs by state, and adds 14/7/2-day lien-cutoff alerts for up to 30 active jobs.</p>
          </div>
          <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
            <Link href="/tools/contract-red-flag-scanner" className="px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider text-center transition">Open Pro Scanner →</Link>
            <a href={STRIPE_PRO_ANNUAL_URL} className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-bold text-xs uppercase tracking-wider text-center transition">Annual $179/yr — Save ~21%</a>
            <a href={STRIPE_PRO_MONTHLY_URL} className="text-center text-[11px] text-slate-400 hover:text-white underline">or $19/month monthly</a>
          </div>
        </div>

        <AffiliateGearSection context="estimating" />
        <PartnerAffiliateCards />
      </main>
      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} SubShieldHQ. Informational tools only; not legal advice. Have construction counsel review clauses before signing.</p>
      </footer>
    </div>
  );
}
