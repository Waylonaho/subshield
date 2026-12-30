import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Markup vs. Margin in Construction — The Math That Eats Profit",
  description: "Markup and margin are not interchangeable. Worked subcontractor examples showing how a 10% markup becomes a much smaller margin.",
  alternates: { canonical: "/guides/markup-vs-margin-construction" },
  openGraph: { title: "Markup vs. Margin in Construction | SubShieldHQ", description: "Why pricing with markup math while thinking in margin quietly gives away profit.", url: "https://www.subshieldhq.com/guides/markup-vs-margin-construction", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
