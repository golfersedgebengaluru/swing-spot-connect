import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { safeAppRedirect } from "../_shared/app-origins.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Compatibility for previously published pages; use the same Auth delivery
  // as the current browser page, without profile lookup or custom email.
  try {
    if (req.method !== "POST") {
      return json({ success: true }, 200);
    }

    const body = await req.json().catch(() => ({}));
    const emailRaw = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    // The recovery link carries a sign-in token, so it may only land on our own site.
    const redirectTo = safeAppRedirect(
      body?.redirect_to ?? `${req.headers.get("origin") || ""}/reset-password`,
      "/reset-password",
    );

    if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      // Silently succeed on bad input — don't leak validation specifics
      return json({ success: true });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const auth = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await auth.auth.resetPasswordForEmail(emailRaw, { redirectTo });
    if (error) {
      console.error("[request-password-reset] recovery failed", { status: error.status, code: error.code });
      return json({ success: false, error: "Unable to request a reset email. Please try again." });
    }

    return json({ success: true });
  } catch {
    console.error("[request-password-reset] recovery request failed");
    return json({ success: false, error: "Unable to request a reset email. Please try again." });
  }
});
