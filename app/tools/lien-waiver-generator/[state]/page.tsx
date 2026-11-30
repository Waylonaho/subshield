import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { STATE_LIEN_RULES, StateLienRule } from "@/lib/statutoryRules";
import StateLienWaiverTool, { STATUTORY_WAIVER_STATES } from "@/components/StateLienWaiverTool";
import AffiliateGearSection from "@/components/AffiliateGearSection";

function slugifyState(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function getRuleBySlug(slug: string): StateLienRule | undefined {
  return Object.values(STATE_LIEN_RULES).find(
    (rule) => slugifyState(rule.name) === slug.toLowerCase()
  );
}

export async function generateStaticParams() {
  return Object.values(STATE_LIEN_RULES).map((rule) => ({
    state: slugifyState(rule.name),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ state: string }>;
}): Promise<Metadata> {
  const { state } = await params;
  const rule = getRuleBySlug(state);

  if (!rule) {
    return { title: "State Lien Waiver Generator Not Found" };
  }

  const slug = slugifyState(rule.name);
  const statutory = STATUTORY_WAIVER_STATES[rule.code];
  const title = `Free ${rule.name} Construction Lien Waiver Generator (Conditional & Unconditional PDF)`;
  const description = statutory
    ? `Generate ${rule.name} conditional and unconditional lien waivers (${statutory.citation}). Includes notary & statutory wording alerts plus free PDF export.`
    : `Generate free ${rule.name} (${rule.code}) conditional and unconditional progress or final lien waivers. Protect your ${rule.lienFilingDays}-day mechanics lien rights.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/tools/lien-waiver-generator/${slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://www.subshieldhq.com/tools/lien-waiver-generator/${slug}`,
      siteName: "SubShieldHQ",
      type: "website",
    },
  };
}

export default async function StateLienWaiverPage({
  params,
}: {
  params: Promise<{ state: string }>;
}) {
  const { state } = await params;
  const rule = getRuleBySlug(state);

  if (!rule) {
    notFound();
  }

  const slug = slugifyState(rule.name);
  const statutory = STATUTORY_WAIVER_STATES[rule.code];
  const allStates = Object.values(STATE_LIEN_RULES).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50 print:hidden">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link
              href={`/lien-deadlines/${slug}`}
              className="text-slate-300 hover:text-white transition hidden sm:inline"
            >
              {rule.code} Lien Calculator
            </Link>
            <Link
              href="/tools/lien-waiver-generator"
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold transition"
            >
              All States
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 flex-1 w-full space-y-10">
        <div className="print:hidden space-y-2">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link href="/" className="hover:text-white">Home</Link>
            <span>/</span>
            <Link href="/tools/lien-waiver-generator" className="hover:text-white">Lien Waivers</Link>
            <span>/</span>
            <span className="text-amber-400">{rule.name}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
            Free {rule.name} Construction Lien Waiver Generator
          </h1>
          <p className="text-slate-400 text-sm max-w-3xl leading-relaxed">
            Create printable Conditional and Unconditional Lien Waivers for {rule.name} ({rule.code}) progress draws and retainage releases.{" "}
            {statutory
              ? `Note: ${rule.name} enforces statutory waiver rules under ${statutory.citation}.`
              : `${rule.name} allows commercial contractual waivers—always use a Conditional waiver until payment clears.`}
          </p>
        </div>

        <StateLienWaiverTool rule={rule} />

        <AffiliateGearSection context="lien_office" />

        <section className="border-t border-slate-800 pt-10 space-y-4 print:hidden">
          <h2 className="text-base font-bold text-white">
            Lien Waiver Generators by State (All 50 States + D.C.)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 text-xs">
            {allStates.map((st) => {
              const stSlug = slugifyState(st.name);
              const isCurrent = st.code === rule.code;
              return (
                <Link
                  key={st.code}
                  href={`/tools/lien-waiver-generator/${stSlug}`}
                  className={`px-3 py-2 rounded-lg border transition truncate ${
                    isCurrent
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-400 font-bold"
                      : "bg-slate-900/50 border-slate-800/80 text-slate-400 hover:text-white hover:border-slate-700"
                  }`}
                >
                  {st.name} ({st.code})
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500 print:hidden">
        © {new Date().getFullYear()} SubShieldHQ. Informational self-help templates only; not legal advice. As an Amazon Associate I earn from qualifying purchases.
      </footer>
    </div>
  );
}
