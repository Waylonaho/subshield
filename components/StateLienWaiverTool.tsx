"use client";

import { useState } from "react";
import { StateLienRule } from "@/lib/statutoryRules";

const STRIPE_PRO_URL = "https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00";

type WaiverType =
  | "conditional_progress"
  | "unconditional_progress"
  | "conditional_final"
  | "unconditional_final";

export interface StatutoryWaiverRule {
  citation: string;
  notaryRequired: boolean;
  warning: string;
}

export const STATUTORY_WAIVER_STATES: Record<string, StatutoryWaiverRule> = {
  AZ: {
    citation: "Ariz. Rev. Stat. § 33-1008",
    notaryRequired: false,
    warning:
      "Arizona mandates strict statutory waiver wording. Unconditional waivers must include statutory warning text in type at least as large as the largest other type on the form.",
  },
  CA: {
    citation: "Cal. Civ. Code §§ 8132–8138",
    notaryRequired: false,
    warning:
      "California requires verbatim statutory forms (Civil Code §§ 8132–8138). Non-conforming waivers are legally void.",
  },
  FL: {
    citation: "Fla. Stat. § 713.20",
    notaryRequired: false,
    warning:
      "Florida prescribes statutory progress and final waiver forms under § 713.20. A lienor cannot be required to sign a non-statutory form.",
  },
  GA: {
    citation: "O.C.G.A. § 44-14-366",
    notaryRequired: true,
    warning:
      "Georgia mandates statutory Interim and Final waiver forms, requires witness/notary execution, and converts waivers into unconditional releases after 90 days unless an Affidavit of Nonpayment is recorded.",
  },
  MA: {
    citation: "M.G.L. c. 254, § 32",
    notaryRequired: false,
    warning:
      "Massachusetts prescribes a statutory partial waiver and subordination form for general contractors with no material deviation permitted.",
  },
  MI: {
    citation: "MCL 570.1115",
    notaryRequired: false,
    warning:
      "Michigan requires waivers to be in substantially the statutory format set forth in MCL 570.1115(9).",
  },
  MO: {
    citation: "Mo. Rev. Stat. § 429.005",
    notaryRequired: false,
    warning:
      "Missouri regulates advance waivers under § 429.005 and requires specific statutory consent wording for residential mechanic's liens.",
  },
  MS: {
    citation: "Miss. Code §§ 85-7-419, 85-7-433",
    notaryRequired: true,
    warning:
      "Mississippi mandates statutory Interim and Final waiver forms, requires notarization, and deems payment made after 60 days unless an Affidavit of Nonpayment is filed.",
  },
  NV: {
    citation: "NRS 108.2457",
    notaryRequired: false,
    warning:
      "Nevada requires statutory waiver forms to be reproduced verbatim; adding non-statutory clauses voids the waiver.",
  },
  TX: {
    citation: "Tex. Prop. Code §§ 53.281–53.284",
    notaryRequired: false,
    warning:
      "Texas mandates exact statutory forms under Property Code § 53.284 (notarization is no longer required for contracts signed on or after Jan. 1, 2022).",
  },
  UT: {
    citation: "Utah Code § 38-1a-802",
    notaryRequired: false,
    warning:
      "Utah requires waivers to follow the statutory forms set out in Utah Code § 38-1a-802.",
  },
  WY: {
    citation: "Wyo. Stat. § 29-10-101",
    notaryRequired: true,
    warning:
      "Wyoming mandates statutory lien waiver language and notarization under Wyo. Stat. § 29-10-101.",
  },
};

export default function StateLienWaiverTool({ rule }: { rule: StateLienRule }) {
  const [waiverType, setWaiverType] = useState<WaiverType>("conditional_progress");
  const [claimantName, setClaimantName] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [ownerName, setOwnerName] = useState<string>("");
  const [projectLocation, setProjectLocation] = useState<string>("");
  const [throughDate, setThroughDate] = useState<string>("");
  const [paymentAmount, setPaymentAmount] = useState<string>("5000.00");
  const [exceptions, setExceptions] = useState<string>("Unbilled change orders and retainage");
  const [legalAccepted, setLegalAccepted] = useState<boolean>(false);

  const statutoryRule = STATUTORY_WAIVER_STATES[rule.code];
  const isUnconditional = waiverType.startsWith("unconditional");
  const isFinal = waiverType.endsWith("final");

  const waiverTitleMap: Record<WaiverType, string> = {
    conditional_progress: "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT",
    unconditional_progress: "UNCONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT",
    conditional_final: "CONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT",
    unconditional_final: "UNCONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT",
  };

  const handlePrint = () => {
    if (!legalAccepted) {
      alert("Please check the self-help acknowledgment box before printing or saving your PDF.");
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-6">
      {isUnconditional ? (
        <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs sm:text-sm print:hidden">
          <strong>⚠️ CRITICAL WARNING:</strong> You selected an <strong>UNCONDITIONAL</strong> waiver. Never sign or deliver an unconditional lien waiver until the check has physically cleared your bank account.
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs sm:text-sm print:hidden">
          <strong>✓ SAFE CHOICE:</strong> A <strong>Conditional</strong> waiver only becomes legally effective once actual payment clears your account.
        </div>
      )}

      {statutoryRule && (
        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/50 text-amber-200 text-xs sm:text-sm print:hidden space-y-1">
          <div className="font-extrabold uppercase tracking-wider text-amber-400">
            ⚖️ {rule.name} Statutory Form Mandate ({statutoryRule.citation})
          </div>
          <p>{statutoryRule.warning}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 print:hidden">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Waiver Type
            </label>
            <select
              value={waiverType}
              onChange={(e) => setWaiverType(e.target.value as WaiverType)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            >
              <option value="conditional_progress">Conditional — Progress Payment (Recommended)</option>
              <option value="conditional_final">Conditional — Final Payment</option>
              <option value="unconditional_progress">Unconditional — Progress Payment (Funds Cleared)</option>
              <option value="unconditional_final">Unconditional — Final Payment (Funds Cleared)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Your Subcontractor Company Name
            </label>
            <input
              type="text"
              placeholder="e.g. Summit Commercial Trades LLC"
              value={claimantName}
              onChange={(e) => setClaimantName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              General Contractor / Customer Name
            </label>
            <input
              type="text"
              placeholder="e.g. Apex General Contractors"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Property Owner Name
            </label>
            <input
              type="text"
              placeholder="e.g. Commerce Center Holdings LLC"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              {rule.name} Job Name &amp; Address
            </label>
            <input
              type="text"
              placeholder={`e.g. 200 Main St, ${rule.name}`}
              value={projectLocation}
              onChange={(e) => setProjectLocation(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
                Payment Amount ($)
              </label>
              <input
                type="text"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
                Work Through Date
              </label>
              <input
                type="date"
                value={throughDate}
                onChange={(e) => setThroughDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {!isFinal && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
                Exceptions / Retained Rights
              </label>
              <input
                type="text"
                value={exceptions}
                onChange={(e) => setExceptions(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={legalAccepted}
              onChange={(e) => setLegalAccepted(e.target.checked)}
              className="mt-0.5 accent-amber-500"
            />
            <span>
              I acknowledge SubShieldHQ is a self-help software tool, not a law firm, and that I am responsible for verifying {rule.name} statutory wording before signing.
            </span>
          </label>

          <button
            type="button"
            onClick={handlePrint}
            disabled={!legalAccepted}
            className={`w-full py-3 rounded-lg font-bold text-sm transition ${
              legalAccepted
                ? "bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
                : "bg-slate-800 text-slate-500 cursor-not-allowed"
            }`}
          >
            Print / Save {rule.code} Waiver as PDF
          </button>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white text-slate-900 rounded-xl p-8 sm:p-10 shadow-xl font-serif text-sm leading-relaxed space-y-5">
            <div className="text-center border-b-2 border-slate-900 pb-4">
              <h2 className="text-lg font-bold tracking-wide uppercase">
                {waiverTitleMap[waiverType]}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                State of {rule.name} ({rule.code})
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 border border-slate-200">
              <div><strong>Claimant:</strong> {claimantName || "[Subcontractor Name]"}</div>
              <div><strong>Customer / GC:</strong> {customerName || "[General Contractor]"}</div>
              <div><strong>Property Owner:</strong> {ownerName || "[Property Owner]"}</div>
              <div><strong>Through Date:</strong> {throughDate || "[YYYY-MM-DD]"}</div>
              <div className="sm:col-span-2"><strong>Job Location:</strong> {projectLocation || `[Project Address, ${rule.code}]`}</div>
              <div className="sm:col-span-2"><strong>Payment Amount:</strong> ${paymentAmount || "0.00"}</div>
            </div>

            {isUnconditional ? (
              <p>
                <strong>NOTICE TO CLAIMANT:</strong> This document waives and releases lien, stop payment notice, and payment bond rights the claimant has for labor and service provided, and equipment and material delivered, to the customer on this job {isFinal ? "through final completion" : `through ${throughDate || "[Through Date]"}`}. The claimant has received the following {isFinal ? "final" : "progress"} payment: <strong>${paymentAmount || "0.00"}</strong>.
              </p>
            ) : (
              <p>
                On receipt by the signer of this document of a check from <strong>{customerName || "[Customer/GC]"}</strong> in the sum of <strong>${paymentAmount || "0.00"}</strong> payable to <strong>{claimantName || "[Claimant]"}</strong> and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release any mechanic&apos;s lien right, any right arising from a payment bond that complies with {rule.name} statute, and any claim for payment on the property of <strong>{ownerName || "[Owner]"}</strong> located at <strong>{projectLocation || "[Job Location]"}</strong> {isFinal ? "for the entire project." : `through ${throughDate || "[Through Date]"}.`}
              </p>
            )}

            {!isFinal && (
              <p className="text-xs bg-slate-50 p-3 border border-slate-200">
                <strong>Exceptions:</strong> This document does not affect any of the following: {exceptions || "None"}.
              </p>
            )}

            <div className="pt-8 grid grid-cols-2 gap-8 text-xs">
              <div>
                <div className="border-b border-slate-900 h-8"></div>
                <p className="mt-1 font-bold">{claimantName || "Authorized Claimant Signature"}</p>
                <p className="text-slate-600">Title / Officer</p>
              </div>
              <div>
                <div className="border-b border-slate-900 h-8"></div>
                <p className="mt-1 font-bold">Date Signed</p>
              </div>
            </div>

            {statutoryRule?.notaryRequired && (
              <div className="pt-4 border-t border-slate-300 text-xs text-slate-700 space-y-2">
                <p className="font-bold uppercase">Notary Acknowledgment ({rule.name} Statutory Requirement)</p>
                <p>Subscribed and sworn to before me this _____ day of ______________, 20____.</p>
                <div className="pt-4">
                  <div className="border-b border-slate-900 w-64 h-6"></div>
                  <p className="mt-1">Notary Public • My Commission Expires: ______________</p>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 text-[10px] text-slate-500 font-sans">
              Self-help template generated via SubShieldHQ. Informational resource only; does not constitute legal advice.
            </div>
          </div>

          <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/40 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 print:hidden">
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                Submitting a {rule.name} Draw or Retainage Waiver?
              </span>
              <h2 className="text-base font-extrabold text-white">
                Track Your {rule.name} Lien Cutoff ({rule.lienFilingDays} Days) Before Retainage Goes Overdue
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Put up to 30 active jobs on automated 14-day, 7-day, and 2-day email countdown alerts for $19/mo.
              </p>
            </div>
            <a
              href={STRIPE_PRO_URL}
              className="shrink-0 px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider transition"
            >
              Activate Pro Alerts ($19/mo) →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
