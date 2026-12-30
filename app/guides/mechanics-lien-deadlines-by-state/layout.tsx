import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Mechanics Lien Deadlines by State — 50-State Reference",
  description: "Preliminary notice and lien filing deadlines for all 50 states, with claimant-tier notes. Verify against your state statute — informational only.",
  alternates: { canonical: "/guides/mechanics-lien-deadlines-by-state" },
  openGraph: { title: "Mechanics Lien Deadlines by State | SubShieldHQ", description: "50-state preliminary notice and lien filing deadline reference for subcontractors.", url: "https://www.subshieldhq.com/guides/mechanics-lien-deadlines-by-state", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
