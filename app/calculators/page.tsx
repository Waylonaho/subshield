import type { Metadata } from "next";
import Link from "next/link";
import { TRADE_PROFILES } from "@/lib/tradeProfiles";
import PartnerAffiliateCards from "@/components/PartnerAffiliateCards";

export const metadata: Metadata = {
  title: "Commercial Subcontractor Bid & Labor Burden Calculators by Trade | SubShieldHQ",
  description:
    "Free trade-specific commercial construction bid calculators. Factor workers' comp, FICA/FUTA payroll burden, overhead recovery, and net profit margin across 20+ specialty trades.",
  alternates: {
    canonical: "/calculators",
  },
  openGraph: {
    title: "Commercial Subcontractor Bid Calculators by Trade | SubShieldHQ",
    description:
      "Calculate true labor burden, overhead markup, and net profit margin for electrical, plumbing, HVAC, concrete, roofing, and 15+ commercial trades.",
    url: "https://www.subshieldhq.com/calculators",
    siteName: "SubShieldHQ",
    type: "website",
  },
};

function formatTradeLabel(slug: string, profile: Record<string, unknown>): string {
  if (typeof profile?.name === "string" && profile.name.trim()) return profile.name;
  if (typeof profile?.title === "string" && profile.title.trim()) return profile.title;
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function TradeCalculatorsHubPage() {
  const trades = Object.entries(TRADE_PROFILES).sort(([slugA, profA], [slugB, profB]) =>
    formatTradeLabel(slugA, profA as unknown as Record<string, unknown>).localeCompare(
      formatTradeLabel(slugB, profB as unknown as Record<string, unknown>)
    )
  );

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Commercial Subcontractor Bid & Labor Burden Calculators",
    description:
      "Trade-calibrated construction estimating calculators for specialty subcontractors.",
    url: "https://www.subshieldhq.com/calculators",
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />

      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link
              href="/tools/labor-burden-calculator"
              className="text-slate-300 hover:text-white transition hidden sm:inline"
            >
              Labor Burden Tool
            </Link>
            <Link
              href="/lien-deadlines"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition"
            >
              State Lien Deadlines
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
            <span className="text-amber-400">Trade Bid Calculators</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Commercial Subcontractor Bid Calculators by Trade
          </h1>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Stop pricing commercial jobs with generic markups. Select your specialty trade below to calculate true fully-burdened labor rates, NCCI workers&apos; comp exposure, overhead recovery, and target net profit margin.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {trades.map(([slug, profile]) => {
            const label = formatTradeLabel(
              slug,
              profile as unknown as Record<string, unknown>
            );
            return (
              <Link
                key={slug}
                href={`/calculators/${slug}-bid-calculator`}
                className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/50 rounded-xl p-5 flex flex-col justify-between space-y-4 transition group"
              >
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Specialty Trade Estimator
                  </span>
                  <h2 className="text-lg font-extrabold text-white group-hover:text-amber-400 transition">
                    {label} Bid Calculator
                  </h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Pre-calibrated labor burden, field crew productivity, and commercial margin targets for {label.toLowerCase()} contractors.
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Free Interactive Tool</span>
                  <span className="text-amber-400 font-bold group-hover:translate-x-0.5 transition-transform">
                    Launch Estimator →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-500">
              Protect What You Bid
            </span>
            <h3 className="text-xl font-bold text-white">
              Already won the job? Lock in your state lien &amp; notice deadlines.
            </h3>
            <p className="text-sm text-slate-400">
              Check statutory preliminary notice windows and generate conditional lien waivers before sending your first pay app.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/lien-deadlines"
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
            >
              Check State Deadlines
            </Link>
            <Link
              href="/tools/lien-waiver-generator"
              className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-sm transition"
            >
              Lien Waiver Generator
            </Link>
          </div>
        </section>
        <PartnerAffiliateCards />
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SubShieldHQ. Informational estimating tools only. As an Amazon Associate I earn from qualifying purchases.
      </footer>
    </div>
  );
}
