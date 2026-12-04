import { adminClient, authenticatedUser, corsHeaders, json } from "../_shared/flutterwave.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await authenticatedUser(req);
    if (!user) return json({ error: "Sign in before starting checkout." }, 401);
    const secret = Deno.env.get("FLW_SECRET_KEY");
    const appUrl = Deno.env.get("APP_URL");
    const amount = Number(Deno.env.get("UGCFLOW_PRO_AMOUNT"));
    const currency = (Deno.env.get("UGCFLOW_PRO_CURRENCY") ?? "NGN").toUpperCase();
    if (!secret || !appUrl || !Number.isFinite(amount) || amount <= 0) {
      return json({ error: "Billing is not configured. Set Flutterwave keys, app URL and plan price." }, 503);
    }

    const db = adminClient();
    const txRef = `UGCFLOW-PRO-${crypto.randomUUID()}`;
    const planId = Deno.env.get("FLW_PRO_PAYMENT_PLAN_ID");
    const { error: insertError } = await db.from("payments").insert({
      user_id: user.id,
      provider: "flutterwave",
      provider_reference: txRef,
      plan: "pro",
      amount,
      currency,
      status: "pending",
    });
    if (insertError) throw insertError;

    const payload: Record<string, unknown> = {
      tx_ref: txRef,
      amount,
      currency,
      redirect_url: `${appUrl.replace(/\/$/, "")}/payment/callback`,
      customer: {
        email: user.email,
        name: user.user_metadata?.full_name ?? user.email,
      },
      customizations: {
        title: "UGCFlow AI Pro",
        description: "UGCFlow AI Pro plan",
        logo: `${appUrl.replace(/\/$/, "")}/favicon.ico`,
      },
      meta: { user_id: user.id, plan: "pro" },
    };
    if (planId) payload.payment_plan = planId;

    const response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || result.status !== "success" || !result.data?.link) {
      await db.from("payments").update({ status: "failed" }).eq("provider_reference", txRef);
      return json({ error: result.message ?? "Could not create Flutterwave checkout." }, 502);
    }
    await db.from("payments").update({ checkout_url: result.data.link }).eq("provider_reference", txRef);
    return json({ checkout_url: result.data.link, tx_ref: txRef });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Checkout failed." }, 500);
  }
});
