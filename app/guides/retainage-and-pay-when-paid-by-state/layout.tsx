import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Retainage & Pay-When-Paid Rules by State",
  description: "State-by-state retainage caps and pay-if-paid enforceability notes for subcontractors. Informational reference — verify with counsel before signing.",
  alternates: { canonical: "/guides/retainage-and-pay-when-paid-by-state" },
  openGraph: { title: "Retainage & Pay-When-Paid by State | SubShieldHQ", description: "Retainage caps and pay-if-paid enforceability, state by state.", url: "https://www.subshieldhq.com/guides/retainage-and-pay-when-paid-by-state", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
