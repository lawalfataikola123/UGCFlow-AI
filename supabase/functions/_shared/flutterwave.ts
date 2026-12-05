import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const configuredAppOrigin = (() => {
  try { return new URL(Deno.env.get("APP_URL") ?? "").origin; }
  catch { return "*"; }
})();

export const corsHeaders = {
  "Access-Control-Allow-Origin": configuredAppOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export function adminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase server configuration is missing.");
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function authenticatedUser(req: Request) {
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anon) throw new Error("Supabase Auth configuration is missing.");
  const client = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}

export async function verifyFlutterwave(id: string | number) {
  const secret = Deno.env.get("FLW_SECRET_KEY");
  if (!secret) throw new Error("Flutterwave is not configured on the server.");
  const response = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(id))}/verify`, {
    headers: { Authorization: `Bearer ${secret}`, Accept: "application/json" },
  });
  const payload = await response.json();
  if (!response.ok || payload.status !== "success" || !payload.data) throw new Error("Flutterwave could not verify this transaction.");
  return payload.data;
}

export async function applyVerifiedPayment(tx: Record<string, any>) {
  const db = adminClient();
  const txRef = String(tx.tx_ref ?? "");
  if (!txRef || tx.status !== "successful") throw new Error("Payment is not successful.");
  const { data: payment, error: findError } = await db.from("payments").select("*").eq("provider_reference", txRef).maybeSingle();
  if (findError) throw new Error("Could not load the payment order: " + findError.message);
  if (!payment) throw new Error("No matching payment order was found.");
  if (payment.provider !== "flutterwave") throw new Error("Payment provider does not match this order.");
  if (String(tx.currency).toUpperCase() !== String(payment.currency).toUpperCase()
      || !Number.isFinite(Number(tx.amount))
      || Number(tx.amount) < Number(payment.amount)) {
    throw new Error("Verified payment amount or currency does not match the order.");
  }
  const metadataUserId = tx.meta?.user_id;
  if (metadataUserId && String(metadataUserId) !== String(payment.user_id)) {
    throw new Error("The verified transaction belongs to a different account.");
  }
  const expectedPlan = payment.plan === "pro_lifetime" ? "lifetime" : "monthly";
  const metadataPlan = tx.meta?.plan;
  if (metadataPlan && String(metadataPlan) !== expectedPlan) {
    throw new Error("The verified transaction plan does not match this order.");
  }
  if (payment.status === "successful" &&
      String(payment.flutterwave_transaction_id ?? "") === String(tx.id)) {
    return payment;
  }

  const isLifetime = payment.plan === "pro_lifetime";
  const { error: updateError } = await db.from("payments").update({
    status: "successful", provider: "flutterwave",
    flutterwave_transaction_id: String(tx.id), updated_at: new Date().toISOString(),
  }).eq("id", payment.id);
  if (updateError) throw updateError;

  const end = isLifetime ? null : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const { error: subError } = await db.from("subscriptions").upsert({
    user_id: payment.user_id,
    provider: "flutterwave",
    provider_customer_id: tx.customer?.id ? String(tx.customer.id) : null,
    provider_subscription_id: txRef,
    plan: payment.plan ?? "pro_monthly",
    status: "active",
    current_period_end: end,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (subError) throw subError;
  return payment;
}
