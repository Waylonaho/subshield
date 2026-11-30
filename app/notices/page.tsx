import type { Metadata } from "next";
import Link from "next/link";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";

function slugifyState(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export const metadata: Metadata = {
  title: "Preliminary Notice Requirements by State (50-State Subcontractor Guide) | SubShieldHQ",
  description:
    "State-by-state guide to mandatory construction preliminary notices, Notice to Owner (NTO), and Notice of Furnishing deadlines across all 50 states + D.C.",
  alternates: {
    canonical: "/notices",
  },
  openGraph: {
    title: "Preliminary Notice Requirements by State | SubShieldHQ",
    description:
      "Check whether your project state requires a 20-day preliminary notice, Notice to Owner, or Notice to Lien Agent before filing a mechanics lien.",
    url: "https://www.subshieldhq.com/notices",
    siteName: "SubShieldHQ",
    type: "website",
  },
};

export default function PreliminaryNoticesHubPage() {
  const allStates = Object.values(STATE_LIEN_RULES).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const mandatoryCount = allStates.filter((s) => s.preliminaryNoticeDays !== null).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link
              href="/lien-deadlines"
              className="text-slate-300 hover:text-white transition hidden sm:inline"
            >
              Lien Deadline Calculators
            </Link>
            <Link
              href="/tools/notice-of-intent-to-lien"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition"
            >
              Notice of Intent Generator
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
            <span className="text-amber-400">Preliminary Notice Guides</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Construction Preliminary Notice Requirements by State
          </h1>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Currently, <strong>{mandatoryCount} jurisdictions</strong> enforce strict early preliminary notice or pre-lien notice windows—missing them can forfeit your mechanics lien rights before an invoice even goes past due. Select your project state below.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allStates.map((rule) => {
            const slug = slugifyState(rule.name);
            const hasMandatory = rule.preliminaryNoticeDays !== null;

            return (
              <Link
                key={rule.code}
                href={`/notices/${slug}-preliminary-notice`}
                className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-xl p-5 flex flex-col justify-between space-y-3 transition group"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-white group-hover:text-amber-400 transition">
                      {rule.name} ({rule.code})
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${
                        hasMandatory
                          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          : "bg-slate-800 text-slate-300 border-slate-700"
                      }`}
                    >
                      {hasMandatory ? `${rule.preliminaryNoticeDays}-Day Window` : "No Early Mandate"}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-300">
                    {rule.statutoryNoticeName}
                  </p>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {rule.notes}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    Lien Filing: <strong>{rule.lienFilingDays} Days</strong>
                  </span>
                  <span className="text-amber-400 font-bold group-hover:translate-x-0.5 transition-transform">
                    Read {rule.code} Guide →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SubShieldHQ. Informational statutory guides only; not legal advice. As an Amazon Associate I earn from qualifying purchases.
      </footer>
    </div>
  );
}
