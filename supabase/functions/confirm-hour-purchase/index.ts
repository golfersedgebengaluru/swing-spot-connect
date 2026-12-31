import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "https://esm.sh/zod@3";
import { finalizePaidCheckout } from "../_shared/checkout-finalize.ts";
import { asCheckoutGateway } from "../_shared/gateway-credentials.ts";
const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers });
const Body = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100).optional(),
});
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Invalid request" });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authed = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: {
          headers: { Authorization: req.headers.get("Authorization") || "" },
        },
      },
    );
    const {
      data: { user },
    } = await authed.auth.getUser();
    if (!user) return reply({ error: "Sign in required" });
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return reply({ error: "Invalid purchase request" });
    const admin = createClient(supabaseUrl, serviceKey);
    const { data: row, error } = await admin
      .from("pending_purchases")
      .select("*")
      .eq("razorpay_order_id", parsed.data.razorpay_order_id)
      .maybeSingle();
    if (error || !row || row.user_id !== user.id)
      return reply({ error: "Purchase not found" });
    if (row.status === "completed")
      return reply({ status: "already_completed" });
    const result = await finalizePaidCheckout(
      { admin, supabaseUrl, serviceKey },
      {
        table: "pending_purchases",
        row,
        city: row.city,
        gateway: asCheckoutGateway(row.payment_gateway),
      },
      parsed.data.razorpay_payment_id ?? null,
    );
    return result.status === "error"
      ? reply({ error: result.error })
      : reply({ status: "completed" });
  } catch (err) {
    console.error("confirm-hour-purchase:", (err as Error).message);
    return reply({
      error:
        "Could not complete purchase. Check your profile before paying again.",
    });
  }
});
