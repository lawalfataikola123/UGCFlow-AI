import { applyVerifiedPayment, corsHeaders, json, verifyFlutterwave } from "../_shared/flutterwave.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const secretHash = Deno.env.get("FLW_SECRET_HASH");
  const signature = req.headers.get("verif-hash");
  if (!secretHash || !signature || signature !== secretHash) {
    return json({ error: "Invalid webhook signature." }, 401);
  }
  try {
    const event = await req.json();
    if (event.event !== "charge.completed" || !event.data?.id) return json({ received: true });
    const tx = await verifyFlutterwave(event.data.id);
    await applyVerifiedPayment(tx);
    return json({ received: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Webhook processing failed." }, 400);
  }
});
