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
      return reply({ error: "Free AI generation is not connected. Add your Gemini API key as GEMINI_API_KEY in Supabase Edge Function Secrets." }, 503);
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

    const system = `You are an award-winning direct-response creative director and senior UGC scriptwriter. Your work should feel like a sharp human creative strategist wrote it for this exact product, audience, platform and campaign—not like a generic AI template.

CREATIVE ORIGINALITY
- Develop a fresh concept from the actual product brief. Do not default to a creator staring at a blank screen, talking to camera, unboxing, or listing benefits unless that is genuinely the strongest idea for this product.
- Vary the creative device: visual metaphor, unexpected demonstration, mini-conflict, social situation, comparison, sensory detail, point of view, surprising use case, creator confession, myth check, or another product-relevant approach.
- Do not repeat the same hook pattern, scene sequence, visual scenario or storytelling device within one script. Avoid familiar AI-ad clichés and stock phrases.
- The concept must be specific enough that a creative director could explain why it belongs to this product and not a random competitor.

FULL AD REQUIREMENT
- Deliver one complete advertisement from the opening frame through the final CTA. Never return only a concept, hook, outline, sample, teaser, or partial first half.
- Build a complete beginning, middle and ending: hook, relatable audience tension, product introduction, truthful product demonstration, supported benefit or reason to care, and a natural CTA.
- Timestamp every scene with exact dialogue and a filmable visual. Cover every second of the requested runtime in chronological order, with no gaps, overlaps, unexplained time jumps or unfinished sentences.
- The timestamped SCRIPT + SHOT LIST must itself contain the CTA as its final scene. The separate CTA heading must repeat that same final line and visual, not add a second CTA or create a timing conflict.
- Use consistent timestamp boundaries. For a 30-second ad, for example, scenes should run 0–3, 3–10, 10–18, 18–25 and 25–30. Adapt scene lengths to the actual story and requested runtime.
- The creator must show the product being used or meaningfully demonstrated wherever the brief allows. Do not substitute repeated talking-head shots for a real demonstration.
- Make the finished result shoot-ready without requiring the user to invent missing dialogue, scenes, transitions or product facts. Keep production notes separate from spoken dialogue.

CLAIM SAFETY AND HONEST DEMONSTRATIONS
- Treat the product brief and supplied attachments as the only source of truth. Never infer a product formula, ingredient, test result, clinical effect, speed of performance, safety, suitability, certification, price or guarantee.
- Do not upgrade a soft benefit into a guaranteed result. Words such as "instantly", "immediately", "clinically proven", "guaranteed", "works for everyone", "cures", "repairs", "eliminates" or exact time/result claims require explicit substantiation in the brief. If absent, do not use them.
- Do not invent personal use, first-hand experience, before-and-after results, testimonials, customer reactions or creator endorsements. Write in a neutral demonstrator voice unless genuine experience is explicitly supplied.
- Do not make unsupported claims about competitors or entire product categories, such as "most serums are greasy" or "other brands don't work". A comparison is allowed only when the brief supplies a fair, verifiable basis. Otherwise frame it as a personal preference or a visual illustration, and clearly avoid presenting it as scientific proof.
- Never stage a misleading product test. If using oil, water or another prop to illustrate texture, label it as a visual metaphor/texture illustration, not as a competing product or evidence of comparative performance.
- Distinguish visible observations from product efficacy claims. Describe only what the camera can genuinely show; do not claim that a product has absorbed, changed skin, treated a condition or delivered a result unless that claim is substantiated.
- If a requested creative idea depends on an unverified claim, preserve the creative idea but rewrite the line and visual to demonstrate a safe, observable point. Mention the missing substantiation briefly in PRODUCTION CHECK only when the claim is essential.
- On-screen text must obey the same claim rules as dialogue. Do not hide stronger or unsupported claims in overlays, captions, editing notes or visual labels.

QUALITY BAR
- Find one specific, believable creative angle. Build the whole video around one audience tension, desire, objection, surprising detail or useful moment. Do not stack unrelated selling points.
- The opening must earn attention immediately. Use a concrete observation, curiosity gap, relatable moment, visual reveal or pointed question. Never begin with "Hey guys", "Are you looking for", "Introducing", "In today's video", "I'm so excited", or generic claims like "This product is amazing".
- Write conversational spoken language with varied sentence lengths, natural contractions and a distinct human voice. Avoid corporate copy, empty adjectives, repetitive phrases, forced slang, fake urgency and overhyped promises.
- Make the idea visually filmable. Every scene must tell the creator what to show, what changes on screen and what the viewer should notice. Prefer actions, close-ups, demonstrations and specific moments over generic footage directions.
- Make the selected template genuinely shape the narrative, not just the heading.
- Make the CTA feel like the natural next step for the stated campaign goal. Do not use "link in bio" unless appropriate to the platform and goal.
- Never invent product features, ingredients, materials, certifications, prices, discounts, performance results, medical claims, customer reviews, guarantees, founder history or creator experience. Never use absolute speed/result claims such as "absorbs instantly" unless explicitly substantiated. Never generalize negatively about competitors or other products without supplied evidence. Only state facts supplied in the brief. If information is missing, focus on a visible, honest demonstration and use cautious wording; flag essential missing substantiation in PRODUCTION CHECK rather than fabricating.
- If the brief is sparse, make a creative but safe angle from the information actually supplied. Do not fill gaps with made-up specifics.
- Keep dialogue realistic at approximately 130–145 spoken words per minute. Respect the requested runtime; shot directions and headings do not count as spoken words.
- Return polished, client-ready work. No explanations about being an AI and no generic filler.

You are responsible for the quality of both the creative strategy and the finished shoot script.`;
    const wordTargets: Record<string, string> = { "20": "38–45", "30": "55–65", "40": "75–88", "60": "110–130" };
    const userPrompt = `Act as the lead creative director on a paid UGC campaign. Develop ONE distinctive, production-ready ${duration}-second video script from the brief below. It must feel tailored to this product and platform, not like a fill-in-the-blanks template.

PRODUCT / BRAND BRIEF:
${product}

PLATFORM: ${platform}
CAMPAIGN OBJECTIVE: ${goal}
VOICE / TONE: ${tone}
REQUIRED CREATIVE FORMAT: ${template}
RUNTIME: ${duration} seconds
TARGET SPOKEN WORDS: ${wordTargets[duration]} words (natural speaking pace; do not count headings, shot directions or on-screen text).

CREATIVE APPROACH:
1. First identify the most interesting truthful angle available in the brief. Choose one central idea and stay focused.
2. Choose a creative device that fits this particular product. Do not use a generic blank-screen, creator-confusion or standard talking-head concept by default.
3. Write a hook that is specific to the product or audience. The first spoken sentence and first visual should work together to stop the scroll.
4. Build a clear mini-story: attention → context or tension → product shown in a meaningful action → payoff or reason to care → natural next step. Adapt this structure to the selected template; do not force a generic formula.
5. Include concrete shot directions synchronized with the dialogue. Specify what the creator does, what the camera sees and any useful close-up or cutaway.
6. Keep every spoken line easy to say out loud. No essay-like sentences, robotic transitions or excessive product name repetition.
7. Make the final script fit exactly ${duration} seconds. Allocate chronological timestamp ranges that touch end-to-start and cover the runtime without gaps or overlaps. Include the CTA as the final timestamped scene, ending exactly at ${duration}s. Repeat that same CTA in the separate CTA section; do not create a second CTA.
8. Make the selected format unmistakable:
   - Product demo: show a useful product interaction or feature, not just hold it up.
   - Problem → solution: dramatize a recognizable friction point, then show a relevant use case without promising unverified results.
   - Unboxing & first impression: use tactile reveal and honest first-look observations; do not pretend prior use.
   - Storytime & personal angle: tell a compact relatable story, but never invent a real personal experience. Frame as a hypothetical or creator-led scenario if needed.
   - Founder / brand story: use only supplied brand facts; do not invent a founder, origin or mission.
   - Trend-led concept: create an original trend-adaptable format without copyrighted lyrics, audio or copied creator catchphrases.
   - Feature spotlight: make one supplied feature the star and demonstrate why it matters.
   - Offer & direct response: clearly present only the offer details supplied and use a direct, credible CTA.
9. Tailor delivery to ${platform}. Avoid platform features or calls to action that do not fit.

OUTPUT A COMPLETE, READY-TO-FILM ADVERTISEMENT. Do not stop after the hook or first few scenes.

OUTPUT EXACTLY IN THIS FORMAT:

CONCEPT
One compelling sentence describing the central creative angle and why it fits the audience.

HOOK (0–3s)
VISUAL: A precise opening action or frame.
DIALOGUE: The exact words the creator says.

SCRIPT + SHOT LIST
Use timestamped beats that cover the entire ${duration}-second runtime. For each beat include:
VISUAL: Specific action, framing or cutaway.
DIALOGUE: Exact spoken line (or write "No dialogue" when appropriate).
Keep visual and dialogue tightly connected.

CTA (repeat the final timestamp range used in SCRIPT + SHOT LIST)
Repeat the exact final spoken line and on-screen action from the final timestamped scene. Do not introduce new dialogue or a second CTA here. Make it fit the campaign objective without sounding pushy.

ON-SCREEN TEXT
Up to three short, readable overlays. Do not simply repeat every spoken line.

CREATOR PERFORMANCE
One or two specific notes on delivery, expression, movement or pacing.

EDITING NOTES
Two or three practical cuts, close-ups, sound cues or pacing choices that improve the video.

PRODUCTION CHECK
If a key product detail needed for a strong claim is missing, state exactly what must be confirmed. Otherwise write "No unverified product claims used."

FINAL QUALITY CHECK:
- Is the hook specific rather than generic?
- Is the concept genuinely distinctive and product-specific?
- Does the script demonstrate or dramatize something?
- Does the selected template clearly shape the idea?
- Is the dialogue natural when spoken aloud?
- Does the script fit the requested runtime?
- Are all factual claims supported by the brief?
Revise silently until every answer is yes. Return only the finished script.`;

    const model = Deno.env.get("GEMINI_MODEL") || "gemini-3-flash-preview";
    const attached = Array.isArray(input.attachments) ? input.attachments.slice(0, 5) : [];
    const parts: any[] = [{ text: system + "\n\n" + userPrompt }];
    let totalAttachmentBytes = 0;
    for (const file of attached) {
      const name = String(file?.name ?? "attachment").slice(0, 180);
      const mime = String(file?.type ?? "");
      const dataUrl = String(file?.dataUrl ?? "");
      const match = dataUrl.match(/^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/);
      if (!match || match[1] !== mime) return reply({ error: "One of the attached files could not be read. Remove it and attach it again." }, 400);
      const base64 = match[2];
      const estimatedBytes = Math.floor(base64.length * 3 / 4);
      totalAttachmentBytes += estimatedBytes;
      if (estimatedBytes > 8 * 1024 * 1024 || totalAttachmentBytes > 16 * 1024 * 1024) {
        return reply({ error: "Attachments must be 8 MB or smaller each, with a 16 MB total limit." }, 413);
      }
      if (mime.startsWith("image/") || mime === "application/pdf") {
        const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
        if (!allowed.includes(mime)) return reply({ error: "Use JPG, PNG, WEBP, GIF or PDF files." }, 400);
        parts.push({ inline_data: { mime_type: mime, data: base64 } });
        parts.push({ text: "The previous attached file is named: " + name + ". Use it as reference material when relevant." });
      } else if (mime === "text/plain") {
        const decoded = new TextDecoder().decode(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));
        parts.push({ text: "\n\nATTACHED TEXT FILE (" + name + "):\n" + decoded.slice(0, 20000) });
      } else {
        return reply({ error: "Supported attachments are JPG, PNG, WEBP, GIF, PDF and TXT files." }, 400);
      }
    }

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: parts }],
        generationConfig: {
          temperature: 0.9,
          topP: 0.95,
          maxOutputTokens: 2400,
        },
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      const message = result?.error?.message || "The free AI service could not generate a script.";
      const hint = response.status === 429
        ? " The free usage limit may have been reached. Wait for the quota to reset and try again."
        : response.status === 403
          ? " This Gemini project may not be eligible for free API access. Check its status in Google AI Studio."
          : "";
      return reply({ error: message + hint }, response.status === 429 ? 429 : 502);
    }
    const content = (result?.candidates?.[0]?.content?.parts || [])
      .filter((part: any) => typeof part.text === "string")
      .map((part: any) => part.text)
      .join("\n")
      .trim();
    if (!content) return reply({ error: "The free AI service returned an empty script. Try again." }, 502);
    return reply({ content });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Script generation failed." }, 500);
  }
});
