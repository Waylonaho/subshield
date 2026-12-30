import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeSupabaseUrl } from "@/lib/supabaseClient";
// gemini-2.5-flash is deprecated by Google and auto-routes to gemini-3.5-flash-lite.
// Use the current stable free-tier model directly (free of charge on the Free tier).
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authentication required. Please log in to your SubShield Pro account." },
        { status: 401 }
      );
    }

    const token = authHeader.replace("Bearer ", "").trim();
    const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (!supabaseUrl || !supabaseServiceKey || !geminiApiKey) {
      return NextResponse.json(
        { error: "Server configuration incomplete." },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Verify authenticated user from Supabase JWT
    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        { error: "Invalid or expired session. Please sign in again." },
        { status: 401 }
      );
    }

    // 2. Check existing `subscriptions` table by user email AND `profiles` table by user id
    let isPaidPro = false;

    if (user.email) {
      const { data: subRow } = await supabaseAdmin
        .from("subscriptions")
        .select("*")
        .ilike("email", user.email)
        .maybeSingle();

      if (subRow) {
        const statusVal = String(
          subRow.status || subRow.subscription_status || "active"
        ).toLowerCase();
        if (
          statusVal === "active" ||
          statusVal === "trialing" ||
          subRow.active === true ||
          subRow.is_active === true
        ) {
          isPaidPro = true;
        }
      }
    }

    if (!isPaidPro) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("subscription_status, is_pro, plan")
        .eq("id", user.id)
        .maybeSingle();

      if (
        profile?.is_pro === true ||
        profile?.subscription_status === "active" ||
        profile?.subscription_status === "trialing" ||
        profile?.plan === "pro"
      ) {
        isPaidPro = true;
      }
    }

    if (!isPaidPro) {
      return NextResponse.json(
        { error: "SubShield Pro subscription required to use the AI Contract Red-Flag Scanner." },
        { status: 403 }
      );
    }

    // 3. Validate input clause
    const { contractText, stateName } = await req.json();
    if (!contractText || typeof contractText !== "string" || contractText.trim().length < 30) {
      return NextResponse.json(
        { error: "Please paste at least one full subcontract paragraph (minimum 30 characters)." },
        { status: 400 }
      );
    }

    const trimmedClause = contractText.slice(0, 12000);

    const prompt = `You are a commercial construction contract risk analyst helping a specialty subcontractor review a General Contractor's subcontract language${stateName ? ` for a project in ${stateName}` : ""}.

Analyze the subcontract text below and return a clear, structured JSON object with:
- "overallRisk": "HIGH" | "MEDIUM" | "LOW"
- "summary": 2-sentence plain-English executive summary of what this language actually does to the subcontractor.
- "redFlags": array of objects, each with:
  - "title": short name of the trap (e.g. "Pay-If-Paid Contingent Payment Clause", "No-Damages-for-Delay", "Broad-Form Indemnification", "Shortened Change-Order Notice Window", "Lien Waiver / Subordination Trap")
  - "severity": "HIGH" | "MEDIUM" | "LOW"
  - "explanation": plain-English explanation of the financial/lien risk
  - "suggestedCounterLanguage": practical redline language a subcontractor can request before signing

Respond ONLY with valid JSON. Do not include markdown fences.

SUBCONTRACT TEXT:
"""
${trimmedClause}
"""`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        { error: `AI analysis failed: ${errText}` },
        { status: 502 }
      );
    }

    const geminiData = await geminiRes.json();
    const rawText =
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText);

    return NextResponse.json({ result: parsed });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze contract." },
      { status: 500 }
    );
  }
}
