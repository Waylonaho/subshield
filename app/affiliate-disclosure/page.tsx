import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Affiliate Disclosure",
  description:
    "How SubShieldHQ partner and affiliate links work, when we may earn a commission, and how recommendations are chosen.",
  openGraph: {
    title: "Affiliate Disclosure | SubShieldHQ",
    description: "How SubShieldHQ partner and affiliate links work and when we may earn a commission.",
    url: "https://www.subshieldhq.com/affiliate-disclosure",
    siteName: "SubShieldHQ",
    locale: "en_US",
    type: "website",
  },
  alternates: { canonical: "/affiliate-disclosure" },
};

export default function AffiliateDisclosurePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl tracking-tight text-white">
            Sub<span className="text-amber-500">Shield</span>HQ
          </Link>
          <Link href="/" className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold transition">
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-12 flex-1 w-full space-y-8 text-sm text-slate-300 leading-relaxed">
        <div className="border-b border-slate-800 pb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-500">Transparency</span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white mt-1">Affiliate Disclosure</h1>
          <p className="text-xs text-slate-500 mt-2">Effective Date: December 30, 2026</p>
        </div>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Some links may earn us a commission</h2>
          <p>
            SubShieldHQ may earn a commission when you click certain partner links on this site and then buy, sign up, or apply through that partner&apos;s program. You do not pay extra because a link is an affiliate or partner link. Where a commission may be earned, the relevant section says so near the recommendation.
          </p>
          <p>
            Partner and gear recommendations are chosen because they are useful to commercial subcontractors — estimating, takeoff, project management, insurance, and jobsite gear. A commission never changes the calculators, deadline references, or legal-information content on this site, and it never buys a favorable review.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Partner application pages</h2>
          <p>
            Until a partner approves SubShieldHQ into its referral program, some partner cards link to that partner&apos;s public partner or application page instead of a tracked referral link. Those clicks do not earn us a commission and do not track you for SubShieldHQ attribution. Once a program is approved in writing, we replace the link with the tracked version and keep this disclosure in place.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Amazon and gear links</h2>
          <p>
            Gear sections may contain Amazon product-search links. As an Amazon Associate, SubShieldHQ earns from qualifying purchases made through those links, at no additional cost to you.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Insurance and regulated products</h2>
          <p>
            Insurance and other regulated products are subject to licensing and marketing rules that vary by state and product. Nothing on this site is an offer or solicitation for insurance in a jurisdiction where it is not permitted. Verify eligibility, licensing, and terms directly with the provider before applying.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Questions</h2>
          <p>
            If a link&apos;s status is unclear, email <a href="mailto:support@subshieldhq.com" className="text-amber-400 underline">support@subshieldhq.com</a> and we will confirm whether that link is tracked or informational.
          </p>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} SubShieldHQ. All rights reserved.</p>
      </footer>
    </div>
  );
}
