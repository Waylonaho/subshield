import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Labor Burden Calculator — True Burdened Crew Cost",
  description: "Free labor burden calculator: wages, FICA, FUTA/SUTA, workers comp, paid leave, and benefits into a true burdened hourly rate.",
  alternates: { canonical: "/tools/labor-burden-calculator" },
  openGraph: { title: "Labor Burden Calculator | SubShieldHQ", description: "Turn base wages into a true burdened crew cost with taxes, insurance, leave, and benefits.", url: "https://www.subshieldhq.com/tools/labor-burden-calculator", siteName: "SubShieldHQ", type: "website" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
