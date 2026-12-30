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
function num(s: string): number {
  const n = Number(String(s).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export default function ChangeOrderCalculatorPage() {
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [laborHours, setLaborHours] = useState("40");
  const [laborRate, setLaborRate] = useState("65");
  const [materials, setMaterials] = useState("1200");
  const [equipment, setEquipment] = useState("300");
  const [subs, setSubs] = useState("0");
  const [markupPct, setMarkupPct] = useState("15");
  const [bondPct, setBondPct] = useState("0");
  const [stateCode, setStateCode] = useState("SC");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const states = Object.values(STATE_LIEN_RULES).sort((a, b) => a.name.localeCompare(b.name));
  const selectedState = STATE_LIEN_RULES[stateCode] || states[0];

  const calc = useMemo(() => {
    const labor = num(laborHours) * num(laborRate);
    const direct = labor + num(materials) + num(equipment) + num(subs);
    const markupAmt = (direct * num(markupPct)) / 100;
    const subtotal = direct + markupAmt;
    const bondAmt = (subtotal * num(bondPct)) / 100;
    const total = subtotal + bondAmt;
    const margin = total > 0 ? ((total - direct) / total) * 100 : 0;
    return { labor, direct, markupAmt, subtotal, bondAmt, total, margin };
  }, [laborHours, laborRate, materials, equipment, subs, markupPct, bondPct]);

  const handlePrint = () => {
    if (!legalAccepted) { alert("Please check the acknowledgment before printing."); return; }
    window.print();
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
          documentType: "Change-Order Pricing Worksheet",
          stateCode: selectedState.code,
          stateName: selectedState.name,
          claimantName: "",
          counterpartyName: "",
          projectLocation: projectName,
          amount: calc.total.toFixed(2),
          referenceDate: "",
          filingWindowDays: selectedState.lienFilingDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) setEmailStatus({ ok: false, msg: data.error || "Could not send email." });
      else { setEmailStatus({ ok: true, msg: "Sent! Check your inbox for your priced worksheet record." }); setRecipientEmail(""); }
    } catch { setEmailStatus({ ok: false, msg: "Network error sending email." }); }
    finally { setSendingEmail(false); }
  };

  const inputCls = "w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500";
  const labelCls = "block text-xs font-semibold text-slate-300 uppercase mb-1.5";
  const row = (label: string, val: string, bold = false) => (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-400">{label}</span>
      <span className={bold ? "font-extrabold text-white" : "font-semibold text-slate-200"}>{val}</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50 print:hidden">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">Sub<span className="text-amber-500">Shield</span>HQ</Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/calculators" className="text-slate-300 hover:text-white transition hidden sm:inline">Bid Calculators</Link>
            <Link href="/tools" className="text-slate-300 hover:text-white transition hidden md:inline">All Tools</Link>
            <Link href="/" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold transition">← Home</Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 flex-1 w-full space-y-8">
        <div className="print:hidden space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">Estimating &amp; Margin Protection</span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Subcontractor Change-Order Pricing Calculator</h1>
          <p className="text-slate-400 text-sm max-w-3xl">
            Price scope changes with labor, materials, equipment, and subs — then apply markup and bond transparently so the change order protects margin instead of donating it. Educational estimating aid; not legal advice.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 print:hidden">
            <div><label className={labelCls}>Project / Job Name</label><input className={inputCls} placeholder="e.g. Greenville Office — Add alternate 2" value={projectName} onChange={(e) => setProjectName(e.target.value)} /></div>
            <div><label className={labelCls}>Change Description</label><input className={inputCls} placeholder="e.g. Added 1,200 SF slab thickening + embeds" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Labor Hours</label><input className={inputCls} value={laborHours} onChange={(e) => setLaborHours(e.target.value)} /></div>
              <div><label className={labelCls}>Burdened Rate ($/hr)</label><input className={inputCls} value={laborRate} onChange={(e) => setLaborRate(e.target.value)} /></div>
            </div>
            <div><label className={labelCls}>Materials ($)</label><input className={inputCls} value={materials} onChange={(e) => setMaterials(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Equipment / Rentals ($)</label><input className={inputCls} value={equipment} onChange={(e) => setEquipment(e.target.value)} /></div>
              <div><label className={labelCls}>Subcontractors ($)</label><input className={inputCls} value={subs} onChange={(e) => setSubs(e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Markup %</label><input className={inputCls} value={markupPct} onChange={(e) => setMarkupPct(e.target.value)} /></div>
              <div><label className={labelCls}>Bond % (if any)</label><input className={inputCls} value={bondPct} onChange={(e) => setBondPct(e.target.value)} /></div>
            </div>
            <div>
              <label className={labelCls}>Project State (for deadline context)</label>
              <select className={inputCls} value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
                {states.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">{selectedState.code}: {selectedState.lienFilingDays}-day lien window under {selectedState.statutoryNoticeName}. Unapproved extras still need notice discipline.</p>
            </div>
            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={legalAccepted} onChange={(e) => setLegalAccepted(e.target.checked)} className="mt-0.5 accent-amber-500" />
              <span>I acknowledge this is an estimating aid, not a quote or legal advice. Confirm change-order notice requirements and markup caps in my subcontract before relying on this price.</span>
            </label>
            <button type="button" onClick={handlePrint} disabled={!legalAccepted} className={`w-full py-3 rounded-lg font-bold text-sm transition ${legalAccepted ? "bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer" : "bg-slate-800 text-slate-500 cursor-not-allowed"}`}>
              Print / Save Worksheet as PDF
            </button>
            <form onSubmit={handleEmailCopy} className="pt-4 border-t border-slate-800 space-y-2.5">
              <label className="block text-xs font-bold text-slate-200">Email Me This Worksheet (Free)</label>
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
                <h2 className="text-lg font-bold tracking-wide uppercase">Change-Order Pricing Worksheet</h2>
                <p className="text-xs text-slate-600 mt-1">{projectName || "[Project / Job Name]"} · {selectedState.name} ({selectedState.code})</p>
              </div>
              <p><strong>Scope:</strong> {description || "[Describe the added/changed work]"}</p>
              <div className="space-y-2 text-slate-800">
                {row(`Labor — ${num(laborHours)} hrs × ${money(num(laborRate))}`, money(calc.labor))}
                {row("Materials", money(num(materials)))}
                {row("Equipment / rentals", money(num(equipment)))}
                {row("Subcontractors", money(num(subs)))}
                <div className="border-t border-slate-300 pt-2">{row("Direct cost subtotal", money(calc.direct), true)}</div>
                {row(`Markup (${num(markupPct)}%)`, money(calc.markupAmt))}
                {row("Subtotal with markup", money(calc.subtotal))}
                {num(bondPct) > 0 ? row(`Bond (${num(bondPct)}%)`, money(calc.bondAmt)) : null}
                <div className="border-t-2 border-slate-900 pt-2">{row("TOTAL CHANGE-ORDER PRICE", money(calc.total), true)}</div>
              </div>
              <p className="text-xs bg-slate-50 border border-slate-200 p-3">
                Implied gross margin on this price: <strong>{calc.margin.toFixed(1)}%</strong>. Remember: markup % ≠ margin %. At {num(markupPct)}% markup, margin is {calc.total > 0 ? (((calc.markupAmt + calc.bondAmt) / calc.total) * 100).toFixed(1) : "0.0"}% before overhead.
              </p>
              <p className="text-xs text-slate-600">
                Submit with written direction, T&amp;M tickets, and photos. Calendar the change-order notice window in your subcontract — late notice is the #1 reason priced extras go unpaid. {selectedState.code} lien window: {selectedState.lienFilingDays} days ({selectedState.statutoryNoticeName}).
              </p>
              <div className="pt-6 grid grid-cols-2 gap-8 text-xs">
                <div><div className="border-b border-slate-900 h-8"></div><p className="mt-1 font-bold">Subcontractor</p><p className="text-slate-600">Date</p></div>
                <div><div className="border-b border-slate-900 h-8"></div><p className="mt-1 font-bold">GC / Owner Approval</p><p className="text-slate-600">Date</p></div>
              </div>
              <div className="pt-4 border-t border-slate-200 text-[10px] text-slate-500 font-sans">
                Estimating worksheet generated via SubShieldHQ. Informational only; not legal advice. Verify markup caps, notice windows, and tax treatment in your subcontract.
              </div>
            </div>

            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/40 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 print:hidden">
              <div className="space-y-1.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">SubShield Pro • $19/mo or $179/yr</span>
                <h2 className="text-base font-extrabold text-white">Save Priced Changes to the Job — With Deadline Alerts</h2>
                <p className="text-xs text-slate-300 leading-relaxed">Pro saves job context and fires 14/7/2-day alerts so a priced change never becomes a missed preliminary-notice or lien deadline across up to 30 active jobs.</p>
              </div>
              <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
                <a href={STRIPE_PRO_MONTHLY_URL} className="px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider text-center transition">Activate Pro ($19/mo) →</a>
                <a href={STRIPE_PRO_ANNUAL_URL} className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-bold text-xs uppercase tracking-wider text-center transition">Annual $179/yr — Save ~21%</a>
              </div>
            </div>
          </div>
        </div>

        <AffiliateGearSection context="estimating" />
        <PartnerAffiliateCards />
      </main>
      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500 print:hidden">
        <p>© {new Date().getFullYear()} SubShieldHQ. Informational tools only; not legal advice.</p>
      </footer>
    </div>
  );
}
