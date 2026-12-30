import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Pro Dashboard — Lien Deadline Tracker",
  description: "SubShield Pro member dashboard for tracking preliminary notice and lien filing deadlines across up to 30 jobs.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
