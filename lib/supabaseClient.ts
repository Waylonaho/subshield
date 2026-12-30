import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Normalize the Supabase project URL.
 * The dashboard URL is often copied as `https://<ref>.supabase.co/rest/v1/`,
 * but supabase-js expects the bare project origin `https://<ref>.supabase.co`.
 * Passing the `/rest/v1/` form makes auth/REST calls fail server-side.
 */
export function normalizeSupabaseUrl(raw?: string | null): string {
  if (!raw) return "";
  return raw.trim().replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

// Build-safe: during `next build` page-data collection the public env vars
// may be absent locally. createClient throws on an empty URL, which previously
// broke builds that import server routes transitively. Fall back to a harmless
// placeholder origin ONLY when env is missing; real deployments always set
// NEXT_PUBLIC_SUPABASE_URL, and server routes re-validate config explicitly
// (returning 500 "Server configuration incomplete") before any query.
let client: SupabaseClient;
try {
  client = createClient(supabaseUrl || "https://placeholder.supabase.co", supabaseAnonKey || "placeholder-anon-key");
} catch {
  client = createClient("https://placeholder.supabase.co", "placeholder-anon-key");
}

export const supabase = client;
