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

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://www.subshieldhq.com";
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/tools`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/calculators`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/lien-deadlines`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/notices`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/guides`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/templates`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/tools/labor-burden-calculator`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/lien-waiver-generator`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/notice-of-intent-to-lien`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/contract-red-flag-scanner`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/tools/retainage-release-letter`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/pay-if-paid-checker`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/change-order-calculator`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/guides/markup-vs-margin-construction`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/guides/mechanics-lien-deadlines-by-state`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/guides/retainage-and-pay-when-paid-by-state`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/templates/subcontractor-bid-template`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  const tradeRoutes: MetadataRoute.Sitemap = Object.keys(TRADE_PROFILES).map(
    (slug) => ({
      url: `${baseUrl}/calculators/${slug}-bid-calculator`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    })
  );

  const stateDeadlineRoutes: MetadataRoute.Sitemap = Object.values(
    STATE_LIEN_RULES
  ).map((rule) => ({
    url: `${baseUrl}/lien-deadlines/${slugifyState(rule.name)}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const stateNoticeRoutes: MetadataRoute.Sitemap = Object.values(
    STATE_LIEN_RULES
  ).map((rule) => ({
    url: `${baseUrl}/notices/${slugifyState(rule.name)}-preliminary-notice`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const stateWaiverWave1Routes: MetadataRoute.Sitemap = WAVE_1_WAIVER_CODES.filter(
    (code) => Boolean(STATE_LIEN_RULES[code])
  ).map((code) => ({
    url: `${baseUrl}/tools/lien-waiver-generator/${slugifyState(
      STATE_LIEN_RULES[code].name
    )}`,
    lastModified: now,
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
