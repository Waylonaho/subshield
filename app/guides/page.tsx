import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Commercial Subcontractor Legal, Lien & Estimating Guides",
  description:
    "Practical commercial construction guides covering 50-state mechanics lien deadlines, retainage and pay-if-paid laws, and true markup vs. gross margin math.",
  openGraph: {
    title: "Commercial Subcontractor Guides | SubShieldHQ",
    description: "50-state lien deadlines, retainage and pay-if-paid rules, and markup vs. margin math for trade contractors.",
    url: "https://www.subshieldhq.com/guides",
    siteName: "SubShieldHQ",
    locale: "en_US",
    type: "website",
  },
  alternates: {
    canonical: "/guides",
  },
};

const GUIDES = [
  {
    href: "/guides/mechanics-lien-deadlines-by-state",
    tag: "50-State Statutory Reference",
    title: "Mechanics Lien & Preliminary Notice Deadlines by State",
    description:
      "Compare mandatory preliminary notice windows, Notice to Owner rules, and final county lien recording deadlines across all 50 states + D.C.",
  },
  {
    href: "/guides/retainage-and-pay-when-paid-by-state",
    tag: "Contract Risk & Cash Flow",
    title: "State-by-State Retainage Caps & Pay-If-Paid Enforceability",
    description:
      "Check statutory retainage withholding limits, release timelines, and whether contingent payment clauses hold up in your state.",
  },
  {
    href: "/guides/markup-vs-margin-construction",
    tag: "Commercial Estimating",
    title: "Markup vs. Margin in Commercial Construction Estimating",
    description:
      "Avoid the classic bidding mistake that cuts net profit in half—with conversion formulas and overhead recovery benchmarks for specialty trades.",
  },
];

export default function GuidesHubPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/tools" className="text-slate-300 hover:text-white transition">
              Free Tools
            </Link>
            <Link
              href="/lien-deadlines"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition"
            >
              Lien Calculators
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
            <span className="text-amber-400">Guides</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Commercial Subcontractor Playbooks &amp; Statutory Guides
          </h1>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            In-depth field references on protecting receivables, decoding subcontract payment clauses, and pricing commercial bids for true net margin.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {GUIDES.map((g) => (
            <Link
              key={g.href}
              href={g.href}
              className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-6 flex flex-col justify-between space-y-5 transition group"
            >
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  {g.tag}
                </span>
                <h2 className="text-lg font-extrabold text-white group-hover:text-amber-400 transition">
                  {g.title}
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">{g.description}</p>
              </div>
              <span className="text-xs font-bold text-amber-400 group-hover:translate-x-0.5 transition-transform">
                Read Full Guide →
              </span>
            </Link>
          ))}
        </div>
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SubShieldHQ. Informational resources only; not legal advice.
      </footer>
    </div>
  );
}
