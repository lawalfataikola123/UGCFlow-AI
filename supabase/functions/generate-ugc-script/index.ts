import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const appOrigin = (() => {
  try { return new URL(Deno.env.get("APP_URL") ?? "").origin; }
  catch { return "*"; }
})();
const corsHeaders = {
  "Access-Control-Allow-Origin": appOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!authorization?.startsWith("Bearer ") || !supabaseUrl || !anonKey) {
      return reply({ error: "Sign in to generate a script." }, 401);
    }
    if (!geminiKey) {
      return reply({ error: "AI script generation is not connected yet. Add GEMINI_API_KEY in Supabase Edge Function Secrets." }, 503);
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser();
    if (authError || !authData.user) return reply({ error: "Your session has expired. Sign in again." }, 401);

    const input = await req.json();
    const product = String(input.product ?? "").trim().slice(0, 1800);
    const platform = String(input.platform ?? "TikTok").trim().slice(0, 80);
    const goal = String(input.goal ?? "Product launch").trim().slice(0, 100);
    const tone = String(input.tone ?? "Authentic & relatable").trim().slice(0, 100);
    const requestedDuration = String(input.duration ?? "30");
    const duration = ["20", "30", "40", "60"].includes(requestedDuration) ? requestedDuration : "30";
    const requestedTemplate = String(input.template ?? "Product demo").trim();
    const allowedTemplates = ["Product demo", "Problem → solution", "Unboxing & first impression", "Storytime & personal angle", "Founder / brand story", "Trend-led concept", "Feature spotlight", "Offer & direct response"];
    const template = allowedTemplates.includes(requestedTemplate) ? requestedTemplate : "Product demo";
    if (product.length < 8) return reply({ error: "Add a little more detail about the product (at least 8 characters)." }, 400);

    const system = "You are a senior UGC creative strategist. Create specific, shootable creator content. Never invent product ingredients, certifications, performance results, testimonials, prices, discounts, or guarantees. If a claim is not in the brief, phrase it as something the creator should demonstrate or verify, not as a fact. Avoid generic hype and fake personal experience.";
    const userPrompt = `Write one original ${duration}-second UGC video script using this brief. Match the spoken word count and scene pacing to ${duration} seconds. Approximate spoken-word targets: 20 seconds = 40–50 words; 30 seconds = 60–75 words; 40 seconds = 80–100 words; 60 seconds = 120–150 words. Do not pad a short script or rush a long one.

Product / brand: ${product}
Platform: ${platform}
Campaign goal: ${goal}
Creative tone: ${tone}
Selected UGC template: ${template}

Build the script around the selected template. Make the format unmistakable: for Problem → solution, open with a relatable problem and show the product as a possible solution without unsupported claims; for Unboxing & first impression, use package reveal and honest first-look reactions without pretending the creator has used it before; for Storytime & personal angle, use a natural narrative and do not invent personal experience; for Founder / brand story, tell the brand purpose using only facts in the brief; for Trend-led concept, use a simple adaptable trend format without relying on copyrighted audio; for Feature spotlight, focus on the strongest supplied feature and show it in action; for Offer & direct response, lead with the supplied offer and a clear CTA, but never invent a discount or price. For Product demo, use a clear show-and-tell structure.

Return plain text with these sections:
1. CONCEPT (one sentence)
2. HOOK (0–3 seconds; spoken line plus visual)
3. BODY (3–22 seconds; natural spoken lines and simple shot directions)
4. CTA (final 3–5 seconds; platform-appropriate and not pushy)
5. ON-SCREEN TEXT (up to 3 short overlays)
6. CREATOR NOTES (one practical filming tip)

Make the script sound spoken, not like an advert. Tailor pacing and framing to the platform. Do not claim the creator has used the product unless the brief says so. Keep it concise and ready to film.`;

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gemini-3.8-flash",
        system_instruction: system,
        input: userPrompt,
        generation_config: { max_output_tokens: duration === "60" ? 1500 : duration === "40" ? 1100 : duration === "30" ? 850 : 650 },
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      const message = result?.error?.message || "The AI provider could not generate a script.";
      return reply({ error: message }, response.status === 429 ? 429 : 502);
    }
    const content = (result?.steps || [])
      .filter((step: any) => step.type === "model_output")
      .flatMap((step: any) => step.content || [])
      .filter((part: any) => part.type === "text" && typeof part.text === "string")
      .map((part: any) => part.text)
      .join("\n")
      .trim();
    if (!content) return reply({ error: "The AI provider returned an empty script. Try again." }, 502);
    return reply({ content });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Script generation failed." }, 500);
  }
});
