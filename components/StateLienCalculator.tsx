"use client";

import { useState, useMemo } from "react";
import { StateLienRule } from "@/lib/statutoryRules";
import { generateIcsFile } from "@/lib/generateIcs";

const STRIPE_PRO_URL = "https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00";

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

function getDaysRemaining(targetDate: Date | null): number | null {
  if (!targetDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(targetDate);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function StateLienCalculator({ rule }: { rule: StateLienRule }) {
  const [projectName, setProjectName] = useState<string>(`${rule.name} Commercial Job`);
  const [firstWorkDate, setFirstWorkDate] = useState<string>("");
  const [lastWorkDate, setLastWorkDate] = useState<string>("");
  const [unpaidAmount, setUnpaidAmount] = useState<string>("15000");

  const { prelimDate, lienDate } = useMemo(() => {
    let pDate: Date | null = null;
    let lDate: Date | null = null;

    if (rule.preliminaryNoticeDays) {
      const triggerBaseStr =
        rule.noticeTrigger === "last_furnishing" ? lastWorkDate : firstWorkDate;
      const baseDate = parseLocalDate(triggerBaseStr);
      if (baseDate) {
        baseDate.setDate(baseDate.getDate() + rule.preliminaryNoticeDays);
        pDate = baseDate;
      }
    }

    if (lastWorkDate && rule.lienFilingDays) {
      const baseLastDate = parseLocalDate(lastWorkDate);
      if (baseLastDate) {
        baseLastDate.setDate(baseLastDate.getDate() + rule.lienFilingDays);
        lDate = baseLastDate;
      }
    }

    return { prelimDate: pDate, lienDate: lDate };
  }, [rule, firstWorkDate, lastWorkDate]);

  const lienDaysLeft = useMemo(() => getDaysRemaining(lienDate), [lienDate]);
  const prelimDaysLeft = useMemo(() => getDaysRemaining(prelimDate), [prelimDate]);

  const parsedBalance = Number(unpaidAmount.replace(/[^0-9.]/g, "")) || 0;

  const riskStatus = useMemo(() => {
    if (lienDaysLeft === null && prelimDaysLeft === null) return null;

    if ((lienDaysLeft !== null && lienDaysLeft < 0)) {
      return {
        level: "EXPIRED",
        badgeClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
        boxClass: "bg-rose-950/40 border-rose-500/40",
        headline: `Statutory Lien Window Expired (${Math.abs(lienDaysLeft)} Days Ago)`,
        detail: `Based on your last work date, the ${rule.lienFilingDays}-day ${rule.name} recording window has passed. Check whether a valid punch-list or change-order furnishing date applies, or consult a ${rule.name} construction attorney about breach-of-contract / bond remedies.`,
      };
    }

    if (
      (lienDaysLeft !== null && lienDaysLeft <= 21) ||
      (prelimDaysLeft !== null && prelimDaysLeft >= 0 && prelimDaysLeft <= 7)
    ) {
      return {
        level: "HIGH RISK — ACTION REQUIRED",
        badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
        boxClass: "bg-amber-950/35 border-amber-500/40",
        headline:
          lienDaysLeft !== null && lienDaysLeft <= 21
            ? `Urgent: Only ${lienDaysLeft} Days Left to Record Your ${rule.name} Lien`
            : `Urgent: Preliminary Notice Due in ${prelimDaysLeft} Days`,
        detail:
          parsedBalance > 0
            ? `You have $${parsedBalance.toLocaleString()} at risk. Send a Certified Mail Notice of Intent immediately so you still have time to record before the cutoff.`
            : `Send your statutory notice via Certified Mail immediately to preserve priority before the filing window closes.`,
      };
    }

    return {
      level: "ACTIVE WINDOW — PROTECTED",
      badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      boxClass: "bg-emerald-950/30 border-emerald-500/35",
      headline:
        lienDaysLeft !== null
          ? `${lienDaysLeft} Calendar Days Remaining in Your ${rule.name} Lien Window`
          : `Preliminary Notice Window Active (${prelimDaysLeft} Days Remaining)`,
      detail:
        parsedBalance > 0
          ? `Your $${parsedBalance.toLocaleString()} balance is currently within the statutory window. Put this job on automated countdown alerts so a slow-paying GC cannot run out the clock.`
          : `Your job is within the statutory protection window. Export calendar reminders or enable automated email warnings below.`,
    };
  }, [lienDaysLeft, prelimDaysLeft, parsedBalance, rule]);

  const handleDownloadCalendar = () => {
    if (!prelimDate && !lienDate) {
      alert("Please enter your project work dates first to calculate deadlines.");
      return;
    }

    const icsString = generateIcsFile(
      projectName || `${rule.name} Project`,
      prelimDate ? formatIsoDate(prelimDate) : null,
      lienDate ? formatIsoDate(lienDate) : ""
    );

    const blob = new Blob([icsString], { type: "text/calendar;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${rule.code}_SubShield_Lien_Deadlines.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const renderPrelimDisplay = () => {
    if (!rule.preliminaryNoticeDays) {
      return "Not Statutorily Mandated";
    }
    if (prelimDate) {
      return prelimDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    if (rule.noticeTrigger === "last_furnishing") {
      return "Enter Last Work Date";
    }
    if (rule.noticeTrigger === "invoice_date") {
      return "Enter First/Invoice Date";
    }
    return "Enter First Work Date";
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
      <div className="border-b border-slate-800 pb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-white">
            Check Your {rule.name} ({rule.code}) Lien Risk &amp; Cutoff Dates
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Statute Reference: {rule.statutoryNoticeName}
          </p>
        </div>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
          {rule.lienFilingDays}-Day Filing Window
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
            Project / Job Name
          </label>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
            First Day of Work
          </label>
          <input
            type="date"
            value={firstWorkDate}
            onChange={(e) => setFirstWorkDate(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
            Last Day of Work
          </label>
          <input
            type="date"
            value={lastWorkDate}
            onChange={(e) => setLastWorkDate(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
            Unpaid Balance ($)
          </label>
          <input
            type="number"
            min="0"
            value={unpaidAmount}
            onChange={(e) => setUnpaidAmount(e.target.value)}
            placeholder="15000"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm font-mono focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Live Risk Assessment Banner */}
      {riskStatus && (
        <div className={`p-5 rounded-xl border space-y-2 ${riskStatus.boxClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${riskStatus.badgeClass}`}
            >
              {riskStatus.level}
            </span>
            {parsedBalance > 0 && (
              <span className="text-xs font-mono text-slate-200">
                Receivable at Risk: <strong>${parsedBalance.toLocaleString()}</strong>
              </span>
            )}
          </div>
          <h3 className="text-base font-extrabold text-white">{riskStatus.headline}</h3>
          <p className="text-xs text-slate-300 leading-relaxed">{riskStatus.detail}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 rounded-xl bg-slate-950 border border-slate-800">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {rule.name} Preliminary Notice Deadline
          </span>
          <div className="text-2xl font-extrabold text-amber-400 mt-1">
            {renderPrelimDisplay()}
          </div>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            {rule.notes}
          </p>
        </div>

        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {rule.name} Final Mechanics Lien Cutoff
          </span>
          <div className="text-2xl font-extrabold text-rose-400 mt-1">
            {lienDate
              ? lienDate.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "Enter Last Work Date"}
          </div>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Calculated {rule.lienFilingDays} calendar days from{" "}
            {rule.lienTrigger === "completion"
              ? "overall project completion"
              : "your last day furnishing labor or materials"}
            .
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
        <button
          onClick={handleDownloadCalendar}
          className="w-full sm:w-auto px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition cursor-pointer"
        >
          Download {rule.code} Calendar Reminders (.ics)
        </button>

        <span className="text-xs text-slate-400">
          One-time `.ics` export for Apple, Google &amp; Outlook calendars
        </span>
      </div>

      {/* Embedded Cutoff Reminder Conversion Box */}
      <div className="rounded-xl bg-gradient-to-r from-amber-500/15 via-slate-950 to-slate-950 border border-amber-500/35 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
            Get Alerts Before This {rule.code} Cutoff
          </span>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            Don&apos;t rely on a single calendar ping. Track up to{" "}
            <strong>30 active jobs</strong> and get automatic{" "}
            <strong>14-day, 7-day, and 2-day email countdown warnings</strong>{" "}
            before your {rule.name} lien rights expire.
          </p>
        </div>
        <a
          href={STRIPE_PRO_URL}
          className="shrink-0 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider transition"
        >
          Send Me Cutoff Alerts ($19/mo) →
        </a>
      </div>
    </div>
  );
}
