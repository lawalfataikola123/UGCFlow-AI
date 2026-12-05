import { adminClient, authenticatedUser, corsHeaders, json } from "../_shared/flutterwave.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await authenticatedUser(req);
    if (!user) return json({ error: "Sign in before starting checkout." }, 401);
    const { plan } = await req.json();
    if (plan !== "monthly" && plan !== "lifetime") {
      return json({ error: "Choose the monthly or lifetime plan." }, 400);
    }
    const secret = Deno.env.get("FLW_SECRET_KEY");
    const appUrl = Deno.env.get("APP_URL");
    const amount = Number(plan === "monthly"
      ? (Deno.env.get("UGCFLOW_MONTHLY_AMOUNT") ?? "5")
      : (Deno.env.get("UGCFLOW_LIFETIME_AMOUNT") ?? "40"));
    const currency = (Deno.env.get("UGCFLOW_CURRENCY") ?? "USD").toUpperCase();
    const monthlyPlanId = Deno.env.get("FLW_MONTHLY_PAYMENT_PLAN_ID");
    if (!secret || !appUrl || !Number.isFinite(amount) || amount <= 0) {
      return json({ error: "Billing is not configured. Add Flutterwave credentials and APP_URL." }, 503);
    }
    if (plan === "monthly" && !monthlyPlanId) {
      return json({ error: "Monthly billing is not ready. Configure the $5/month Flutterwave payment plan first." }, 503);
    }

    const db = adminClient();
    const txRef = `UGCFLOW-${plan.toUpperCase()}-${crypto.randomUUID()}`;
    const { error: insertError } = await db.from("payments").insert({
      user_id: user.id,
      provider: "flutterwave",
      provider_reference: txRef,
      plan: plan === "monthly" ? "pro_monthly" : "pro_lifetime",
      amount,
      currency,
      status: "pending",
    });
    if (insertError) throw insertError;

    const payload: Record<string, unknown> = {
      tx_ref: txRef,
      amount,
      currency,
      redirect_url: `${appUrl.replace(/\/$/, "")}/?payment=callback`,
      customer: { email: user.email, name: user.user_metadata?.full_name ?? user.email },
      customizations: {
        title: plan === "monthly" ? "UGCFlow AI Pro Monthly" : "UGCFlow AI Pro Lifetime",
        description: plan === "monthly" ? "UGCFlow AI Pro, $5 per month" : "UGCFlow AI Pro, lifetime access",
        logo: `${appUrl.replace(/\/$/, "")}/favicon.ico`,
      },
      meta: { user_id: user.id, plan },
    };
    if (plan === "monthly") payload.payment_plan = monthlyPlanId;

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
