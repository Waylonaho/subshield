/**
 * Lightweight conversion event tracker.
 * - No third-party analytics script, no fingerprinting, no cookies set here.
 * - Sends same-origin beacon to /api/events when available; silently no-ops
 *   in dev or if the endpoint is absent. Failures never break the UX.
 * - Captures UTM params from the landing URL (source/medium/campaign) and
 *   stores them in sessionStorage for downstream lead/checkout attribution.
 */
export type TrackEvent =
  | "calculator_completed"
  | "document_copy_sent"
  | "magic_link_sent"
  | "checkout_clicked"
  | "scanner_run"
  | "scanner_denied"
  | "affiliate_clicked"
  | "portal_opened";

const UTM_KEY = "subshield_utm";

export function captureUtms() {
  if (typeof window === "undefined") return;
  try {
    const q = new URLSearchParams(window.location.search);
    const utm = {
      source: q.get("utm_source") || "",
      medium: q.get("utm_medium") || "",
      campaign: q.get("utm_campaign") || "",
    };
    if (utm.source || utm.medium || utm.campaign) {
      sessionStorage.setItem(UTM_KEY, JSON.stringify(utm));
    }
  } catch {}
}

export function getUtms(): { source: string; medium: string; campaign: string } {
  if (typeof window === "undefined") return { source: "", medium: "", campaign: "" };
  try {
    const raw = sessionStorage.getItem(UTM_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { source: "", medium: "", campaign: "" };
}

export function track(event: TrackEvent, props?: Record<string, string | number | boolean>) {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({
    event,
    path: window.location.pathname,
    utm: getUtms(),
    props: props || {},
    ts: new Date().toISOString(),
  });
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/events", blob)) return;
    }
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
