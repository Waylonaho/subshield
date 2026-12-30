import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Notice of Intent to Lien Generator — Protect Your Filing Window",
  description: "Free notice of intent to lien generator for subcontractors. Fill the fields, print the notice, and serve it before your state deadline. Not legal advice.",
  alternates: { canonical: "/tools/notice-of-intent-to-lien" },
  openGraph: { title: "Notice of Intent to Lien Generator | SubShieldHQ", description: "Build a notice of intent to lien and serve it before the deadline kills your leverage.", url: "https://www.subshieldhq.com/tools/notice-of-intent-to-lien", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
