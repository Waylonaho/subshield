import Link from "next/link";

/**
 * Direct (non-Impact) affiliate partner cards.
 * URLs link to the public partner-program pages. Replace with tracked
 * affiliate links after approval (see AFFILIATE_APPLICATIONS.md).
 * Payout language mirrors each program's own published terms — no
 * earnings are promised or guaranteed.
 */
export interface PartnerAffiliate {
  name: string;
  badge: string;
  blurb: string;
  cta: string;
  url: string;
  note?: string;
}

export const PARTNER_AFFILIATES: PartnerAffiliate[] = [
  {
    name: "Presuo",
    badge: "Takeoff & Estimating",
    blurb:
      "AI takeoff and estimating software built for specialty trades. Up to 40% recurring commission for up to 24 months for approved partners.",
    cta: "See the Presuo Partner Program",
    url: "https://presuo.com/en/partners-program",
  },
  {
    name: "Tendermeister",
    badge: "Bids & Estimating",
    blurb:
      "Estimating and bid management for contractors. 25% recurring commission for 12 months on paid invoices for approved partners.",
    cta: "See the Tendermeister Partner Program",
    url: "https://tendermeister.com/us_en/partner/",
  },
  {
    name: "Square Takeoff",
    badge: "Digital Takeoff",
    blurb:
      "Digital takeoff software with a branded partner portal. 20% commission each month a referred customer stays subscribed, up to one year.",
    cta: "See the Square Takeoff Partner Program",
    url: "https://squaretakeoff.com/blog/construction-software-referral-partner-program/",
  },
  {
    name: "ContractorTools",
    badge: "Contractor Software",
    blurb:
      "Back-office and operations tools for contractors. 20% of subscription revenue during the first 12 months; referred clients get two free months.",
    cta: "See the ContractorTools Affiliate Program",
    url: "https://contractortools.com/affiliate",
  },
  {
    name: "We Insure Things",
    badge: "Contractor Insurance",
    blurb:
      "Contractor insurance placed through licensed producers. Licensed producers receive 30% of new-business commission received; unlicensed partners receive $100 per eligible referral or the state maximum if lower. Licensing and eligibility rules apply.",
    cta: "See the We Insure Things Partner Program",
    url: "https://weinsurethings.com/partners/",
    note: "Insurance referrals are subject to state licensing rules. SubShieldHQ does not provide insurance advice.",
  },
];

export default function PartnerAffiliateCards({
  title = "Tools Contractors Use Alongside SubShieldHQ",
  subtitle = "Direct partner programs for takeoff, estimating, and contractor coverage. SubShieldHQ may earn a commission when you join through these links — at no extra cost to you.",
  partners = PARTNER_AFFILIATES,
}: {
  title?: string;
  subtitle?: string;
  partners?: PartnerAffiliate[];
}) {
  return (
    <section className="space-y-4 print:hidden">
      <div className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">
          Partner Software &amp; Services
        </span>
        <h2 className="text-xl font-extrabold text-white">{title}</h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-3xl leading-relaxed">
          {subtitle}
        </p>
        <p className="text-[11px] text-slate-500 max-w-3xl leading-relaxed">
          Affiliate disclosure: links on this page are affiliate links. If you join through them, SubShieldHQ may earn a commission at no extra cost to you.{" "}
          <Link href="/affiliate-disclosure" className="text-amber-400 hover:underline font-semibold">
            Read our affiliate disclosure
          </Link>
          .
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {partners.map((p) => (
          <div
            key={p.name}
            className="bg-slate-950 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-slate-700 transition"
          >
            <div className="space-y-1.5">
              <span className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                {p.badge}
              </span>
              <h3 className="text-sm font-bold text-white leading-snug">{p.name}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{p.blurb}</p>
              {p.note ? (
                <p className="text-[11px] text-slate-500 leading-relaxed">{p.note}</p>
              ) : null}
            </div>
            <div>
              <a
                href={p.url}
                target="_blank"
                rel="nofollow sponsored noopener"
                className="inline-block w-full text-center px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-amber-500 text-slate-200 hover:text-slate-950 border border-slate-700 hover:border-amber-500 font-bold text-xs transition"
              >
                {p.cta} →
              </a>
            </div>
          </div>
        ))}
        <div className="bg-slate-950 border border-dashed border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <span className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
              Also Useful
            </span>
            <h3 className="text-sm font-bold text-white leading-snug">
              Keep Your Deadlines Covered Free
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Generate a conditional waiver or check your state lien deadline
              before the next pay app goes out.
            </p>
          </div>
          <Link
            href="/lien-deadlines"
            className="inline-block w-full text-center px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 border border-slate-700 font-bold text-xs transition"
          >
            Check State Lien Deadlines →
          </Link>
        </div>
      </div>
    </section>
  );
}
