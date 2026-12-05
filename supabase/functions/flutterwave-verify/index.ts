import { applyVerifiedPayment, authenticatedUser, corsHeaders, json, verifyFlutterwave } from "../_shared/flutterwave.ts";
import { adminClient } from "../_shared/flutterwave.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await authenticatedUser(req);
    if (!user) return json({ error: "Sign in to verify your payment." }, 401);
    const { transaction_id, tx_ref } = await req.json();
    if (!transaction_id || !tx_ref) return json({ error: "Transaction ID and reference are required." }, 400);
    const db = adminClient();
    const { data: order, error: orderError } = await db.from("payments").select("user_id,provider_reference,status")
      .eq("provider_reference", String(tx_ref)).maybeSingle();
    if (orderError) throw new Error("Could not look up the payment order: " + orderError.message);
    if (!order || order.user_id !== user.id) return json({ error: "Payment reference not found for this account." }, 404);

    const tx = await verifyFlutterwave(transaction_id);
    if (String(tx.tx_ref) !== String(tx_ref)) return json({ error: "Transaction reference mismatch." }, 400);
    const payment = await applyVerifiedPayment(tx);
    return json({ success: true, plan: payment.plan ?? "pro" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Payment verification failed." }, 400);
  }
});
