import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Pay-If-Paid Clause Checker — Free Subcontract Clause Screen",
  description: "Free pay-if-paid clause checker for subcontractors. Paste a payment clause and see the trap in plain English before you sign. Informational only.",
  alternates: { canonical: "/tools/pay-if-paid-checker" },
  openGraph: { title: "Pay-If-Paid Clause Checker | SubShieldHQ", description: "Screen pay-if-paid and pay-when-paid language before it screens you out of payment.", url: "https://www.subshieldhq.com/tools/pay-if-paid-checker", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
