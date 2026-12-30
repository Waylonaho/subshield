import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Subcontractor Bid Template — Free Estimator Spreadsheet",
  description: "Free subcontractor bid estimator template: executive summary, labor burden, materials takeoff, and change-order log in one spreadsheet.",
  alternates: { canonical: "/templates/subcontractor-bid-template" },
  openGraph: { title: "Subcontractor Bid Template | SubShieldHQ", description: "Free bid estimator spreadsheet with burden, takeoff, and change-order tabs.", url: "https://www.subshieldhq.com/templates/subcontractor-bid-template", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
