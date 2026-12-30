import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Free Commercial Subcontractor Bid & Payment Templates",
  description:
    "Download free commercial subcontractor bid proposal spreadsheets, conditional lien waiver templates, and Notice of Intent demand letters.",
  openGraph: {
    title: "Free Subcontractor Bid & Payment Templates | SubShieldHQ",
    description: "Free bid estimator spreadsheet, lien waiver templates, and Notice of Intent demand letters.",
    url: "https://www.subshieldhq.com/templates",
    siteName: "SubShieldHQ",
    locale: "en_US",
    type: "website",
  },
  alternates: {
    canonical: "/templates",
  },
};

export default function TemplatesHubPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/tools" className="text-slate-300 hover:text-white transition">
              All Tools
            </Link>
            <Link
              href="/calculators"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition"
            >
              Trade Calculators
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-12 flex-1 w-full space-y-10">
        <div className="space-y-3 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <span>/</span>
            <span className="text-amber-400">Templates</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Commercial Subcontractor Bid &amp; Payment Templates
          </h1>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Ready-to-use estimating sheets and printable payment protection forms built for specialty trade contractors.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            href="/templates/subcontractor-bid-template"
            className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-6 flex flex-col justify-between space-y-5 transition group"
          >
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                CSV / Excel Estimating Sheet
              </span>
              <h2 className="text-lg font-extrabold text-white group-hover:text-amber-400 transition">
                Commercial Subcontractor Bid Template
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Structured takeoff breakdown with labor burden, material waste, equipment, overhead recovery, and gross margin checks.
              </p>
            </div>
            <span className="text-xs font-bold text-amber-400">Download Bid Template →</span>
          </Link>

          <Link
            href="/tools/lien-waiver-generator"
            className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-6 flex flex-col justify-between space-y-5 transition group"
          >
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                50-State PDF Form
              </span>
              <h2 className="text-lg font-extrabold text-white group-hover:text-amber-400 transition">
                Conditional &amp; Unconditional Lien Waiver Forms
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Generate clean progress and final payment lien releases with statutory state warnings and exception carve-outs.
              </p>
            </div>
            <span className="text-xs font-bold text-amber-400">Create Lien Waiver PDF →</span>
          </Link>

          <Link
            href="/tools/notice-of-intent-to-lien"
            className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-6 flex flex-col justify-between space-y-5 transition group"
          >
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Collections Demand Letter
              </span>
              <h2 className="text-lg font-extrabold text-white group-hover:text-amber-400 transition">
                Notice of Intent to File Mechanics Lien Template
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Pre-loaded with state statutory citations to demand past-due invoices via Certified Mail before recording a lien.
              </p>
            </div>
            <span className="text-xs font-bold text-amber-400">Create Demand Letter →</span>
          </Link>
        </div>
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SubShieldHQ. Informational templates only; not legal advice.
      </footer>
    </div>
  );
}
