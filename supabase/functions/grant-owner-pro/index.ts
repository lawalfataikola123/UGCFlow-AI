import { adminClient, authenticatedUser, corsHeaders, json } from "../_shared/flutterwave.ts";

const OWNER_EMAIL = "borabannergeorge@gmail.com";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const user = await authenticatedUser(req);
    if (!user) return json({ error: "Sign in to activate your owner membership." }, 401);
    if ((user.email ?? "").trim().toLowerCase() !== OWNER_EMAIL) {
      return json({ error: "This account is not eligible for the owner membership." }, 403);
    }

    const db = adminClient();
    const { error } = await db.from("subscriptions").upsert({
      user_id: user.id,
      provider: "manual_owner_grant",
      provider_customer_id: null,
      provider_subscription_id: "UGCFLOW-OWNER-LIFETIME",
      plan: "pro_lifetime",
      status: "active",
      current_period_end: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });

    if (error) {
      console.error("Owner Pro grant failed:", error.message);
      return json({ error: "Could not activate owner membership. Please try again later." }, 500);
    }

    return json({ success: true, plan: "pro_lifetime", email: OWNER_EMAIL });
  } catch (error) {
    console.error("Owner Pro grant error:", error);
    return json({ error: "Owner membership activation failed." }, 500);
  }
});
