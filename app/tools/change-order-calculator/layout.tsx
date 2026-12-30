import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Change Order Calculator — Price Extras Without Eating Margin",
  description: "Free change order calculator for subcontractors. Add labor, materials, equipment, and subs, then apply markup so extras stop subsidizing the GC.",
  alternates: { canonical: "/tools/change-order-calculator" },
  openGraph: { title: "Change Order Calculator | SubShieldHQ", description: "Price change orders with labor, materials, equipment, subs, and markup — before you sign the extra work.", url: "https://www.subshieldhq.com/tools/change-order-calculator", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
