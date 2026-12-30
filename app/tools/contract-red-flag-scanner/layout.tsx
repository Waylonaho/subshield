import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "GC Subcontract Red-Flag Scanner — Pro AI Clause Review",
  description: "SubShield Pro AI scanner for GC subcontract clauses: pay-if-paid traps, lien waivers, delay and indemnity risk in plain English. Informational only — not legal advice.",
  alternates: { canonical: "/tools/contract-red-flag-scanner" },
  openGraph: { title: "GC Subcontract Red-Flag Scanner | SubShieldHQ", description: "Pro members: scan subcontract clauses for payment, waiver, delay, and indemnity traps.", url: "https://www.subshieldhq.com/tools/contract-red-flag-scanner", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
