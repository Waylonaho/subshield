import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Lien Waiver Generator — Conditional & Final Waivers by State",
  description: "Free mechanics lien waiver generator. Build conditional and final waiver documents by state with retainage exceptions. Informational only — not legal advice.",
  alternates: { canonical: "/tools/lien-waiver-generator" },
  openGraph: { title: "Lien Waiver Generator | SubShieldHQ", description: "Generate conditional and final lien waivers by state. Always except retainage until funds clear.", url: "https://www.subshieldhq.com/tools/lien-waiver-generator", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
