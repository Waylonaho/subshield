import { MetadataRoute } from "next";
import { STATE_LIEN_RULES } from "@/lib/statutoryRules";
import { TRADE_PROFILES } from "@/lib/tradeProfiles";

function slugifyState(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// Wave 1: 12 states with statutory lien waiver forms
const WAVE_1_WAIVER_CODES = [
  "AZ",
  "CA",
  "FL",
  "GA",
  "MA",
  "MI",
  "MO",
  "MS",
  "NV",
  "TX",
  "UT",
  "WY",
];

/**
 * Truthful lastModified dates: the date the underlying content/rules were
 * last substantively reviewed — NOT "today" on every crawl. Bump a date only
 * when that route's content actually changes.
 */
const REVIEWED = {
  coreTools: new Date("2026-12-30T00:00:00Z"),
  wave2Tools: new Date("2026-12-30T00:00:00Z"),
  guides: new Date("2026-12-30T00:00:00Z"),
  legal: new Date("2026-12-30T00:00:00Z"),
  stateRules: new Date("2026-12-30T00:00:00Z"),
};

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://www.subshieldhq.com";

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: REVIEWED.coreTools, changeFrequency: "weekly", priority: 1.0 },
    { url: `${baseUrl}/tools`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/calculators`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/lien-deadlines`, lastModified: REVIEWED.stateRules, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/notices`, lastModified: REVIEWED.stateRules, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/guides`, lastModified: REVIEWED.guides, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/templates`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.85 },
    { url: `${baseUrl}/tools/labor-burden-calculator`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/tools/lien-waiver-generator`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/tools/notice-of-intent-to-lien`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/tools/contract-red-flag-scanner`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.85 },
    { url: `${baseUrl}/tools/retainage-release-letter`, lastModified: REVIEWED.wave2Tools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/tools/pay-if-paid-checker`, lastModified: REVIEWED.wave2Tools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/tools/change-order-calculator`, lastModified: REVIEWED.wave2Tools, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/guides/markup-vs-margin-construction`, lastModified: REVIEWED.guides, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/guides/mechanics-lien-deadlines-by-state`, lastModified: REVIEWED.guides, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/guides/retainage-and-pay-when-paid-by-state`, lastModified: REVIEWED.guides, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/templates/subcontractor-bid-template`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/affiliate-disclosure`, lastModified: REVIEWED.legal, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/about`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/contact`, lastModified: REVIEWED.coreTools, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/privacy`, lastModified: REVIEWED.legal, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: REVIEWED.legal, changeFrequency: "yearly", priority: 0.3 },
  ];

  const tradeRoutes: MetadataRoute.Sitemap = Object.keys(TRADE_PROFILES).map((slug) => ({
    url: `${baseUrl}/calculators/${slug}-bid-calculator`,
    lastModified: REVIEWED.coreTools,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const stateDeadlineRoutes: MetadataRoute.Sitemap = Object.values(STATE_LIEN_RULES).map((rule) => ({
    url: `${baseUrl}/lien-deadlines/${slugifyState(rule.name)}`,
    lastModified: REVIEWED.stateRules,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const stateNoticeRoutes: MetadataRoute.Sitemap = Object.values(STATE_LIEN_RULES).map((rule) => ({
    url: `${baseUrl}/notices/${slugifyState(rule.name)}-preliminary-notice`,
    lastModified: REVIEWED.stateRules,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const stateWaiverWave1Routes: MetadataRoute.Sitemap = WAVE_1_WAIVER_CODES.filter(
    (code) => Boolean(STATE_LIEN_RULES[code])
  ).map((code) => ({
    url: `${baseUrl}/tools/lien-waiver-generator/${slugifyState(STATE_LIEN_RULES[code].name)}`,
    lastModified: REVIEWED.coreTools,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  return [
    ...staticRoutes,
    ...tradeRoutes,
    ...stateDeadlineRoutes,
    ...stateNoticeRoutes,
    ...stateWaiverWave1Routes,
  ];
}
