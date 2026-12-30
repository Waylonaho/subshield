import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Retainage Release Letter Generator — Get Your 5–10% Back",
  description: "Free retainage release letter generator. Document completion, demand release, and calendar your lien deadline while you wait. Not legal advice.",
  alternates: { canonical: "/tools/retainage-release-letter" },
  openGraph: { title: "Retainage Release Letter Generator | SubShieldHQ", description: "Generate a retainage release demand letter and protect the deadline behind it.", url: "https://www.subshieldhq.com/tools/retainage-release-letter", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
