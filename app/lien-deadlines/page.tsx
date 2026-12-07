import type { Metadata } from "next";
import Link from "next/link";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";

function slugifyState(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export const metadata: Metadata = {
  title: "50-State Mechanics Lien & Preliminary Notice Calculators | SubShieldHQ",
  description:
    "Select your project state to calculate statutory preliminary notice deadlines, final mechanics lien recording windows, and free .ics calendar reminders across all 50 states + D.C.",
  alternates: {
    canonical: "/lien-deadlines",
  },
};

export default function LienDeadlinesDirectoryPage() {
  const allStates = Object.values(STATE_LIEN_RULES).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link
              href="/guides/mechanics-lien-deadlines-by-state"
              className="text-slate-300 hover:text-white transition hidden sm:inline"
            >
              50-State Comparison Chart
            </Link>
            <Link
              href="/dashboard"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition"
            >
              Pro Alerts ($19/mo)
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-12 flex-1 w-full space-y-10">
        <div className="space-y-3 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <span>/</span>
            <span className="text-amber-400">State Lien Calculators</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Mechanics Lien &amp; Preliminary Notice Calculators by State
          </h1>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Choose your project jurisdiction below to run a live statutory risk check, verify preliminary notice triggers, and export calendar cutoff reminders.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allStates.map((rule) => {
            const slug = slugifyState(rule.name);
            return (
              <Link
                key={rule.code}
                href={`/lien-deadlines/${slug}`}
                className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-xl p-5 flex flex-col justify-between space-y-3 transition group"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-base font-extrabold text-white group-hover:text-amber-400 transition">
                      {rule.name} ({rule.code})
                    </span>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      {rule.lienFilingDays} Days
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5">
                    {rule.statutoryNoticeName}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-300">
                  <span>
                    Prelim Notice:{" "}
                    <strong>
                      {rule.preliminaryNoticeDays
                        ? `${rule.preliminaryNoticeDays} Days`
                        : "Not Mandated"}
                    </strong>
                  </span>
                  <span className="text-amber-400 font-semibold group-hover:translate-x-0.5 transition-transform">
                    Open Calculator →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SubShieldHQ. Informational tools only; not legal advice. As an Amazon Associate I earn from qualifying purchases.
      </footer>
    </div>
  );
}
