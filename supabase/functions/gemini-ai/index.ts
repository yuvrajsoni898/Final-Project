// Supabase Edge Function: gemini-ai
// Secure server-side AI integration powered by Google Gemini 2.0 Flash
// Authenticates the user JWT, queries ONLY that user's RLS-protected records from Supabase,
// strips PII, and grounds all responses strictly in verified database figures.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_MODEL = "gemini-2.0-flash";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function parseDateParts(dateStr: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || "");
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1 };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized: Missing bearer token." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY") || "";

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse({ error: "Server Supabase environment not configured." }, 500);
    }

    // Create user-scoped Supabase client (inherits caller's JWT so RLS enforces auth.uid() = user_id)
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: "Unauthorized: Invalid or expired session." }, 401);
    }

    if (!geminiApiKey) {
      return jsonResponse(
        { error: "GEMINI_API_KEY is not configured in Supabase Edge Function secrets." },
        500
      );
    }

    const { action, payload } = await req.json();
    if (!action || !payload || typeof payload !== "object") {
      return jsonResponse({ error: "Missing action or payload in request body." }, 400);
    }

    let prompt = "";
    let systemInstruction = "";
    let responseMimeType = "text/plain";

    // 1. SMART ADD ACTION
    if (action === "smart-add") {
      const { text, currentDate } = payload as { text?: unknown; currentDate?: string };
      if (typeof text !== "string" || !text.trim() || text.length > 500) {
        return jsonResponse({ error: "Invalid expense text (must be 1-500 characters)." }, 400);
      }

      systemInstruction =
        "You are an expense extraction assistant. Extract transaction details and output ONLY a valid JSON object with no markdown formatting.";

      prompt = `
Analyze the following expense input: "${text.trim()}"
Current Date Reference: ${currentDate || new Date().toISOString().split("T")[0]}

Rules:
1. amount: Number > 0.
2. description: Clean short title describing the spend.
3. category: Strictly one of ["Food", "Travel", "Study", "Entertainment", "Shopping", "Bills", "Health", "Other"].
4. date: YYYY-MM-DD (resolve relative words like today/yesterday against Current Date Reference).
5. payment_method: Strictly one of ["UPI", "Cash", "Card"]. Default to "UPI" if unspecified.

Output format (strict JSON only):
{"amount": 120, "description": "Pizza with friends", "category": "Food", "date": "2026-12-01", "payment_method": "UPI"}
`;
      responseMimeType = "application/json";
    } else if (
      action === "chat" ||
      action === "weekly-insights" ||
      action === "jarvis-intent"
    ) {
      // Query ONLY the authenticated user's records directly from Supabase (RLS enforced)
      const [profRes, expRes, incRes, catRes] = await Promise.all([
        userClient
          .from("profiles")
          .select("monthly_budget, currency")
          .eq("id", user.id)
          .maybeSingle(),
        userClient
          .from("expenses")
          .select("amount, description, category, payment_method, date")
          .eq("user_id", user.id)
          .order("date", { ascending: false })
          .limit(500),
        userClient
          .from("incomes")
          .select("amount, source, payment_method, date")
          .eq("user_id", user.id)
          .order("date", { ascending: false })
          .limit(200),
        userClient
          .from("category_budgets")
          .select("category, limit_amount")
          .eq("user_id", user.id),
      ]);

      if (expRes.error) {
        return jsonResponse({ error: `Failed to read user expenses: ${expRes.error.message}` }, 500);
      }

      const monthlyBudget = Number(profRes.data?.monthly_budget ?? 6000);
      const currency = String(profRes.data?.currency || "INR");
      const allExpenses = expRes.data || [];
      const allIncomes = incRes.error ? [] : incRes.data || [];
      const categoryBudgets = catRes.data || [];

      const now = new Date();
      const currM = now.getUTCMonth();
      const currY = now.getUTCFullYear();
      const prevDate = new Date(Date.UTC(currY, currM - 1, 1));
      const prevM = prevDate.getUTCMonth();
      const prevY = prevDate.getUTCFullYear();
      const daysInMonth = new Date(Date.UTC(currY, currM + 1, 0)).getUTCDate();
      const daysElapsed = Math.max(1, now.getUTCDate());
      const daysLeftInMonth = Math.max(1, daysInMonth - now.getUTCDate() + 1);

      const thisMonthExpenses = allExpenses.filter((e) => {
        const p = parseDateParts(String(e.date));
        return p && p.month === currM && p.year === currY;
      });
      const lastMonthExpenses = allExpenses.filter((e) => {
        const p = parseDateParts(String(e.date));
        return p && p.month === prevM && p.year === prevY;
      });
      const thisMonthIncomes = allIncomes.filter((i) => {
        const p = parseDateParts(String(i.date));
        return p && p.month === currM && p.year === currY;
      });

      const totalSpentThisMonth = thisMonthExpenses.reduce((s, e) => s + Number(e.amount), 0);
      const totalSpentLastMonth = lastMonthExpenses.reduce((s, e) => s + Number(e.amount), 0);
      const incomeThisMonth = thisMonthIncomes.reduce((s, i) => s + Number(i.amount), 0);
      const remainingBudget = Math.max(0, monthlyBudget - totalSpentThisMonth);
      const averageDailySpending = Math.round(totalSpentThisMonth / daysElapsed);
      const safeDailySpend = Math.floor(remainingBudget / daysLeftInMonth);

      const categoryTotalsThisMonth: Record<string, number> = {};
      thisMonthExpenses.forEach((e) => {
        categoryTotalsThisMonth[e.category] =
          (categoryTotalsThisMonth[e.category] || 0) + Number(e.amount);
      });

      const categoryTotalsLastMonth: Record<string, number> = {};
      lastMonthExpenses.forEach((e) => {
        categoryTotalsLastMonth[e.category] =
          (categoryTotalsLastMonth[e.category] || 0) + Number(e.amount);
      });

      let highestCategory = "None";
      let highestCategoryAmount = 0;
      for (const [cat, amt] of Object.entries(categoryTotalsThisMonth)) {
        if (amt > highestCategoryAmount) {
          highestCategoryAmount = amt;
          highestCategory = cat;
        }
      }

      // Sanitized financial context (NO PII: no email, user_id, phone, college, hostel, notes)
      const verifiedDbContext = {
        currency,
        monthlyBudget,
        totalSpentThisMonth,
        totalSpentLastMonth,
        monthOverMonthDelta: totalSpentThisMonth - totalSpentLastMonth,
        incomeThisMonth,
        savingsThisMonth: incomeThisMonth - totalSpentThisMonth,
        remainingBudget,
        averageDailySpending,
        safeDailySpend,
        daysElapsed,
        daysLeftInMonth,
        highestCategory: { category: highestCategory, amount: highestCategoryAmount },
        categoryTotalsThisMonth,
        categoryTotalsLastMonth,
        categoryBudgetLimits: categoryBudgets,
        topFiveExpensesThisMonth: [...thisMonthExpenses]
          .sort((a, b) => Number(b.amount) - Number(a.amount))
          .slice(0, 5)
          .map((e) => ({
            amount: Number(e.amount),
            description: String(e.description).slice(0, 80),
            category: e.category,
            date: e.date,
            payment_method: e.payment_method,
          })),
      };

      if (action === "chat") {
        const { message, history } = payload as {
          message?: unknown;
          history?: Array<{ role: string; content: string }>;
        };
        if (typeof message !== "string" || !message.trim() || message.length > 1000) {
          return jsonResponse({ error: "Invalid chat message (must be 1-1000 characters)." }, 400);
        }

        const sanitizedHistory = Array.isArray(history)
          ? history.slice(-6).map((h) => ({
              role: h.role === "user" ? "user" : "assistant",
              content: String(h.content || "").slice(0, 500),
            }))
          : [];

        systemInstruction =
          "You are PocketPilot AI, an expert personal finance assistant. Answer concisely and accurately using ONLY the verified database metrics provided in UserFinancialContext. NEVER invent, guess, or fabricate any transaction, category, or number not present in the context. If data is empty or zero, state that honestly.";

        prompt = `
UserFinancialContext (Authoritative Server-Verified Database Summary):
${JSON.stringify(verifiedDbContext, null, 2)}

RecentConversation:
${JSON.stringify(sanitizedHistory, null, 2)}

UserQuestion: "${message.trim()}"

Provide a clear, accurate, concise answer strictly grounded in UserFinancialContext.
`;
      } else if (action === "jarvis-intent") {
        const { message, history } = payload as {
          message?: unknown;
          history?: Array<{ role: string; content: string }>;
        };
        if (typeof message !== "string" || !message.trim() || message.length > 1000) {
          return jsonResponse({ error: "Invalid JARVIS command (must be 1-1000 characters)." }, 400);
        }

        const sanitizedHistory = Array.isArray(history)
          ? history.slice(-6).map((h) => ({
              role: h.role === "user" ? "user" : "assistant",
              content: String(h.content || "").slice(0, 500),
            }))
          : [];

        systemInstruction =
          "You are J.A.R.V.I.S., a futuristic personal finance assistant inside PocketPilot. Classify user requests into either a conversational query response ('query') OR one strictly whitelisted safe action from [navigate_to_dashboard, navigate_to_transactions, navigate_to_analytics, navigate_to_budget, navigate_to_reports, navigate_to_splits, navigate_to_chat, navigate_to_settings, navigate_to_download, open_add_expense_modal, open_add_income_modal, add_expense, add_income, reduce_expense, edit_last_expense, search_transactions, set_budget, delete_last_transaction, generate_report, export_transactions_csv, export_pdf_report, add_friend, list_friends_splits, change_theme, change_hero_theme, sign_out, minimize_assistant, stop_speaking]. Return ONLY valid JSON. NEVER invent any financial figure, balance, transaction, or category spend not present in UserFinancialContext.";

        prompt = `
UserFinancialContext (Authoritative Server-Verified Database Summary):
${JSON.stringify(verifiedDbContext, null, 2)}

RecentConversation:
${JSON.stringify(sanitizedHistory, null, 2)}

UserCommand: "${message.trim()}"

Rules:
1. If asking a question or seeking advice/explanation, set "intent": "query" and answer concisely using ONLY UserFinancialContext numbers. Avoid guaranteeing future outcomes.
2. If triggering a whitelisted action, set "intent" to the exact action name and provide typed "args":
   - add_expense: { "amount": number, "description": string, "category": "Food"|"Travel"|"Study"|"Entertainment"|"Shopping"|"Bills"|"Health"|"Other", "payment_method": "UPI"|"Cash"|"Card", "date": "YYYY-MM-DD" }
   - add_income: { "amount": number, "description": string, "source": "Allowance"|"Stipend"|"Freelance"|"Part-Time"|"Scholarship"|"Gift"|"Refund"|"Other", "payment_method": "UPI"|"Cash"|"Card" }
   - set_budget: { "amount": number, "category"?: ExpenseCategory }
   - search_transactions: { "query"?: string, "category"?: ExpenseCategory, "dateFilter"?: "last_7_days"|"this_month"|"this_year" }
   - change_theme: { "mode": "dark"|"light" }
3. If ambiguous, set "intent": "query" and ask a concise clarifying question in "reply".

Return strictly valid JSON:
{"intent":"query","args":{},"reply":"Concise JARVIS response","explanation":"Brief breakdown of how metrics were computed"}
`;
        responseMimeType = "application/json";
      } else {
        systemInstruction =
          "You are a financial analyst. Analyze the verified database context and return strictly valid JSON with pattern, warning, and savingTip grounded ONLY in the provided numbers. Never invent figures.";

        prompt = `
VerifiedFinancialContext:
${JSON.stringify(verifiedDbContext, null, 2)}

Return strictly valid JSON:
{
  "pattern": "1-2 sentence observation grounded in real category totals.",
  "warning": "1-2 sentence alert grounded in monthly budget pace or category overages.",
  "savingTip": "1-2 sentence actionable saving suggestion grounded in their highest spending category."
}
`;
        responseMimeType = "application/json";
      }
    } else {
      return jsonResponse({ error: `Unsupported action: ${String(action)}` }, 400);
    }

    const geminiPayload = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: {
        temperature: 0.1,
        responseMimeType,
      },
    };

    const geminiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${geminiApiKey}`;
    const response = await fetch(geminiEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(geminiPayload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return jsonResponse(
        { error: `Gemini API error: ${response.status} - ${errorText}` },
        response.status
      );
    }

    const data = await response.json();
    const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

    return jsonResponse({
      success: true,
      result: candidateText,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return jsonResponse({ error: message }, 500);
  }
});
