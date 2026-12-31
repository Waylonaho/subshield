"use client";

import { useState } from "react";
import Link from "next/link";

const NAV = [
  { href: "/tools", label: "Tools" },
  { href: "/calculators", label: "Calculators" },
  { href: "/lien-deadlines", label: "Lien Deadlines" },
  { href: "/notices", label: "Notices" },
  { href: "/guides", label: "Guides" },
  { href: "/templates", label: "Templates" },
];

export default function SiteHeader({
  proHref = "/dashboard",
  proLabel = "Member Login",
  showProButton = true,
}: {
  proHref?: string;
  proLabel?: string;
  showProButton?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3 min-w-0">
        <Link href="/" className="font-extrabold text-xl tracking-tight text-white shrink-0">
          Sub<span className="text-amber-500">Shield</span>HQ
        </Link>

        {/* Desktop nav */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-5 text-xs font-semibold min-w-0">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-slate-300 hover:text-white transition">
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <Link
            href={proHref}
            className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold transition"
          >
            {proLabel}
          </Link>
          {showProButton && (
            <a
              href="https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00"
              className="hidden md:inline-block text-xs px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold transition whitespace-nowrap"
            >
              Pro — $19/mo
            </a>
          )}
          {/* Mobile menu toggle */}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
          >
            <span aria-hidden="true" className="text-base leading-none">{open ? "✕" : "☰"}</span>
          </button>
        </div>
      </div>

      {/* Mobile nav panel */}
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="lg:hidden border-t border-slate-800 bg-slate-900/95">
          <ul className="max-w-6xl mx-auto px-4 py-3 grid grid-cols-2 gap-1 text-sm">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className="block px-3 py-2.5 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white font-semibold"
                >
                  {n.label}
                </Link>
              </li>
            ))}
            <li className="col-span-2 pt-1">
              <a
                href="https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00"
                className="block text-center px-3 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-extrabold text-sm"
              >
                Activate Pro — $19/mo
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
