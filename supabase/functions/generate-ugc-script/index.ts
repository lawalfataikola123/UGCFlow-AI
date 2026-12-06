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


function findUnsupportedClaims(script: string, brief: string): string[] {
  const productionIndex = script.search(/(?:^|\\n)\\s*PRODUCTION CHECK\\s*(?:\\n|$)/i);
  const affirmative = (productionIndex >= 0 ? script.slice(0, productionIndex) : script).toLowerCase();
  const evidence = brief.toLowerCase();
  const rules: Array<{ label: string; output: RegExp; evidence: RegExp }> = [
    { label: "non-greasy / greasy finish", output: /\\b(?:non[- ]?greasy|greaseless|not greasy|no greasy residue|greasy\\s+(?:finish|feel|residue))\\b/i, evidence: /\\b(?:non[- ]?greasy|greaseless|not greasy|no greasy residue|greasy\\s+(?:finish|feel|residue))\\b/i },
    { label: "non-sticky / tack-free feel", output: /\\b(?:non[- ]?sticky|not sticky|tack[- ]?free|sticky[- ]?free|no tackiness|no sticky residue)\\b/i, evidence: /\\b(?:non[- ]?sticky|not sticky|tack[- ]?free|sticky[- ]?free|no tackiness|no sticky residue)\\b/i },
    { label: "comfort / skin feel", output: /\\b(?:feels? comfortable|comfortable (?:on (?:the )?skin|feel)|comforting feel|gentle on (?:the )?skin)\\b/i, evidence: /\\b(?:feels? comfortable|comfortable (?:on (?:the )?skin|feel)|comforting feel|gentle on (?:the )?skin)\\b/i },
    { label: "lightweight formula or feel", output: /\\blightweight\\b/i, evidence: /\\blightweight\\b/i },
    { label: "fast absorption or drying", output: /\\b(?:fast[- ]?absorbing|quickly absorbs?|absorbs? (?:quickly|fast|instantly|into (?:the )?skin)|quick[- ]?drying|dries? quickly|instant absorption)\\b/i, evidence: /\\b(?:fast[- ]?absorbing|quickly absorbs?|absorbs? (?:quickly|fast|instantly|into (?:the )?skin)|quick[- ]?drying|dries? quickly|instant absorption)\\b/i },
    { label: "smoothness or smoother skin", output: /\\b(?:smoother|smooth(?:ing)? (?:skin|complexion|texture)|improves? skin texture)\\b/i, evidence: /\\b(?:smoother|smooth(?:ing)? (?:skin|complexion|texture)|improves? skin texture)\\b/i },
    { label: "refreshed, glowing, softer, firmer or plumper skin", output: /\\b(?:refresh(?:ed|ing)|glow(?:ing)?|radiance|softer skin|softening|firmer skin|firming|plumper skin|plumping|clearer skin|clear skin|reduc(?:es?|ing) (?:the appearance of )?(?:pores|redness|fine lines|wrinkles|blemishes))\\b/i, evidence: /\\b(?:refresh(?:ed|ing)|glow(?:ing)?|radiance|softer skin|softening|firmer skin|firming|plumper skin|plumping|clearer skin|clear skin|reduc(?:es?|ing) (?:the appearance of )?(?:pores|redness|fine lines|wrinkles|blemishes))\\b/i },
    { label: "brightening / brighter complexion", output: /\\b(?:brighten(?:s|ing)?|brighter[- ]looking|radiant(?:-looking)? complexion)\\b/i, evidence: /\\b(?:brighten(?:s|ing)?|brighter[- ]looking|radiant(?:-looking)? complexion)\\b/i },
    { label: "dullness or uneven skin tone results", output: /\\b(?:dull(?:ness)?|uneven[- ]looking skin tone|uneven skin tone|dark spots|hyperpigmentation)\\b/i, evidence: /\\b(?:dull(?:ness)?|uneven[- ]looking skin tone|uneven skin tone|dark spots|hyperpigmentation)\\b/i },
    { label: "hydration or moisturising effect", output: /\\b(?:hydrat(?:es?|ing|ed)|moisturi[sz](?:es?|ing|ed)|locks? in moisture)\\b/i, evidence: /\\b(?:hydrat(?:es?|ing|ed)|moisturi[sz](?:es?|ing|ed)|locks? in moisture)\\b/i },
    { label: "suitability or skin safety", output: /\\b(?:for all skin types|suitable for sensitive skin|safe for sensitive skin|dermatologist[- ]tested|hypoallergenic)\\b/i, evidence: /\\b(?:for all skin types|suitable for sensitive skin|safe for sensitive skin|dermatologist[- ]tested|hypoallergenic)\\b/i },
    { label: "fragrance / scent attribute", output: /\\b(?:fragrance[- ]free|unscented|no fragrance|no scent)\\b/i, evidence: /\\b(?:fragrance[- ]free|unscented|no fragrance|no scent)\\b/i },
    { label: "unverified liquid or cream appearance", output: /\\b(?:clear|transparent|watery|runny|thick (?:white )?cream|white cream|creamy texture|thin liquid|milky (?:serum|liquid)|gel texture)\\b/i, evidence: /\\b(?:clear|transparent|watery|runny|thick (?:white )?cream|white cream|creamy texture|thin liquid|milky (?:serum|liquid)|gel texture)\\b/i },
  ];
  const violations = rules.filter((rule) => rule.output.test(affirmative) && !rule.evidence.test(evidence)).map((rule) => rule.label);
  if (/\\b(?:most|many|other|traditional|regular)\\s+(?:serums?|products?|skincare|brands?)\\b.{0,100}\\b(?:greasy|heavy|sticky|do not work|don't work)\\b/i.test(affirmative)
      && !/\\b(?:most|many|other|traditional|regular)\\s+(?:serums?|products?|skincare|brands?)\\b.{0,100}\\b(?:greasy|heavy|sticky|do not work|don't work)\\b/i.test(evidence)) {
    violations.push("unsupported comparison with other skincare products");
  }
  return [...new Set(violations)];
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
- The HOOK (0–3s) section is a preview/reference of the first scene, not an additional scene. In SCRIPT + SHOT LIST, start at 3s and continue from there. Never repeat the hook dialogue or opening action as a second timed scene.
- Timestamp every beat with exact dialogue and a filmable visual. The combined HOOK (0–3s) plus SCRIPT + SHOT LIST (3s to the end) must cover every second of the requested runtime in chronological order, with no gaps, overlaps, unexplained time jumps or unfinished sentences.
- The final timed beat in SCRIPT + SHOT LIST must be the CTA and end exactly at the requested runtime. The separate CTA heading is a reference only: repeat that same final time range, exact dialogue and visual, without adding a second CTA.
- Use consistent timestamp boundaries that touch end-to-start. For a 30-second ad, for example, HOOK is 0–3s and the remaining SCRIPT beats might be 3–10s, 10–18s, 18–25s and 25–30s. Adapt scene lengths to the story and requested runtime.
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
- Do not use a staged prop test, blotting paper, scarf, water drop, oil comparison, sticky-finger test or other visual as proof of a product property unless the brief explicitly supports that test and its interpretation. A visual metaphor may be used only when it cannot reasonably mislead viewers into believing it proves a product result.
- A product attribute is usable only to the extent stated in the brief. For example, "lightweight" does not authorize "zero residue", "absorbs instantly", "non-sticky all day" or a guaranteed skin result. Do not convert a sensory description into a measurable or absolute claim.
- Apply a strict claim-evidence ledger before drafting. For each product-related assertion, identify the exact supporting phrase in the brief or attachment. If no exact support exists, remove the assertion or rewrite it as a clearly subjective preference that does not imply a verified product property.
- Do not infer absorption, drying speed, residue, tackiness, finish, skin feel after application, compatibility, suitability or results from the words "lightweight" or "comfortable". Those are separate claims and each requires its own explicit support.
- A creator touching their face, tapping skin, holding a hand to the light or showing a close-up does not prove that a product is non-sticky, absorbed, non-greasy, effective or suitable. Do not narrate those conclusions from visuals alone.
- Use only exact sensory attributes stated in the brief. A safe visual may show dispensing, spreading or the visible consistency, but dialogue must describe only what is genuinely observable and must not imply an unverified outcome.
- In PRODUCTION CHECK, list each material product claim that still needs confirmation, using concise wording such as "Confirm whether the finished feel is non-greasy; this is not stated in the brief." Do not claim the entire ad is verified if even one material claim lacks evidence. If no claims need confirmation, state that only after the full audit.
- Before writing the final answer, conduct a silent claim audit across EVERY section: CONCEPT, HOOK, all dialogue, all visuals, ON-SCREEN TEXT, CREATOR PERFORMANCE, EDITING NOTES and PRODUCTION CHECK. For every statement about the product, ask whether the exact fact is supported by the brief or attachments. Rewrite or remove anything unsupported, exaggerated, absolute, implied by a misleading demonstration, or stronger than the source wording.
- Conduct a separate consistency audit: the opening hook must appear only once in the timeline; timeline ranges must join exactly; the final CTA in the timeline and CTA heading must match word-for-word and action-for-action; and the Production Check must accurately reflect the claims that remain.
- Never write "No unverified product claims used" as a default. Use that exact sentence only after checking the entire finished advertisement and confirming that every product claim is supported. If a claim was removed because evidence is missing, briefly name the evidence that would be needed only if it is genuinely relevant to the brief.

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
- Treat the spoken-word target as a hard limit, not a suggestion. Count every word in HOOK dialogue plus SCRIPT dialogue, including the final CTA exactly once. Do not count the duplicated CTA reference, headings, timestamps, visuals, overlays or production notes. If over the upper limit, rewrite shorter; never solve timing by asking the creator to speak unnaturally fast.
- Keep dialogue concise enough for natural pauses, product handling and visual actions. For 60 seconds, do not exceed 130 spoken words; aim near the middle of the requested range.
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
7. Make the combined HOOK and SCRIPT fit exactly ${duration} seconds. HOOK is the first 0–3s scene and is shown only once. SCRIPT + SHOT LIST starts at 3s, continues chronologically and includes the final CTA scene ending exactly at ${duration}s. The separate CTA section repeats the final scene exactly as a reference; it is not another scene.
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
Continue the timeline from 3s through exactly ${duration}s. Do not repeat the 0–3s hook here. The combined HOOK and SCRIPT beats must cover the full runtime with touching timestamp boundaries and no overlaps or gaps. For each beat include:
VISUAL: Specific action, framing or cutaway.
DIALOGUE: Exact spoken line (or write "No dialogue" when appropriate).
Keep visual and dialogue tightly connected. The final SCRIPT beat must be the CTA and end exactly at ${duration}s.

CTA (reference the final timestamp range used in SCRIPT + SHOT LIST)
Repeat the exact final spoken line and on-screen action from the final timed scene. This is a reference copy only, not another scene. Make it fit the campaign objective without sounding pushy.

ON-SCREEN TEXT
Up to three short, readable overlays. Do not simply repeat every spoken line.

CREATOR PERFORMANCE
One or two specific notes on delivery, expression, movement or pacing.

EDITING NOTES
Two or three practical cuts, close-ups, sound cues or pacing choices that improve the video.

PRODUCTION CHECK
If a key product detail needed for a strong claim is missing, state exactly what must be confirmed. Otherwise write "No unverified product claims used."

FINAL QUALITY CHECK (perform silently; do not print this checklist):
- Hook appears once only; SCRIPT starts at 3s.
- All time ranges join exactly, cover the full runtime and finish at exactly ${duration}s.
- The final timed scene is the CTA, and the CTA reference matches it exactly.
- Count spoken words across HOOK and SCRIPT dialogue only. Keep within the requested target range without rushing or padding.
- Audit every product-related claim and implication in every output section against the brief and attachments. Remove unsupported claims, exaggerated wording, absolute promises and misleading visual demonstrations.
- Do not use props or staged tests to imply proof of a product property.
- Production Check accurately reports any essential missing evidence and never contradicts the script.
- For every sensory or performance claim, verify the exact supporting wording in the brief; "lightweight" and "comfortable" alone do not substantiate "absorbs", "non-sticky", "non-greasy", "no residue" or "quick-drying".
- If a claim cannot be matched to explicit evidence, either remove it from all sections or identify it specifically in PRODUCTION CHECK as requiring confirmation.
- Recount spoken words after all edits and keep the result within the exact runtime target.
- Is the hook specific, the concept distinctive, the selected template clear, and the dialogue natural?
Revise silently until all checks pass. Return only the finished script.`;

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
          maxOutputTokens: 8192,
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
    const candidate = result?.candidates?.[0];
    const content = (candidate?.content?.parts || [])
      .filter((part: any) => typeof part.text === "string")
      .map((part: any) => part.text)
      .join("\n")
      .trim();
    if (candidate?.finishReason === "MAX_TOKENS") {
      return reply({ error: "The AI response reached its output limit before the script was complete. Please try again with a shorter product brief or fewer attachments." }, 502);
    }
    if (!content) return reply({ error: "The free AI service returned an empty script. Try again." }, 502);

    // Independent final editorial pass: check the complete ad against the supplied
    // brief, remove unsupported claims, and reconcile the timeline/CTA/checklist.
    const auditPrompt = `You are the final compliance editor for a UGC production script. Audit and revise the draft below using ONLY the product brief and campaign details supplied here. Return the corrected complete script in the same required section format. Do not explain your edits.

PRODUCT / BRAND BRIEF:
${product}

PLATFORM: ${platform}
CAMPAIGN OBJECTIVE: ${goal}
VOICE / TONE: ${tone}
FORMAT: ${template}
RUNTIME: ${duration} seconds

DRAFT TO AUDIT:
${content}

MANDATORY FINAL REPAIRS:
- Treat the brief above as the only evidence. Do not treat claims written in the draft as evidence.
- Remove any claim about product performance, skin results, ingredients, formula, sensory feel, suitability, speed, safety or efficacy unless that exact fact is explicitly supported by the brief.
- In particular, "lightweight" does NOT prove non-greasy, non-sticky, comfortable after application, fast-absorbing, residue-free or suitable for all-day wear. Do not use any of those unless explicitly stated.
- Do not disparage or generalize about other skincare/products (for example, "heavy products feel greasy all day") unless the brief provides evidence. Frame the audience tension around time, simplicity or routine clutter instead.
- "Designed to", "helps", "may", "can" and "with consistent use" do NOT make an unsupported efficacy or sensory claim safe. Remove it unless supported.
- Do not claim improved dullness, brightness, uneven tone or any skin result unless the brief explicitly substantiates that result.
- A visual showing a serum drop, spreading texture or application may describe only what is visibly shown. Do not infer the finished skin feel or a result from the visual.
- If the exact liquid colour/viscosity is unknown, do not prescribe a particular colour, thinness or fluid movement. Use a neutral shot of the sealed bottle, label, dropper or application only if that does not imply an unverified property.
- The Production Check must name every material missing fact that the script still depends on. If unsupported claims are removed entirely, say that they were removed and do not ask for irrelevant confirmations. Never write "No unverified product claims used" if any unsupported claim remains anywhere.
- Check every section, including concept, hook, dialogue, visuals, overlays, performance and editing notes. A claim hidden in a visual direction or overlay is still a claim.
- The hook appears once in the timeline. SCRIPT starts at 3s. Time ranges must join exactly and end at ${duration}s.
- The final timed scene is the CTA. The CTA heading is a reference copy of that exact final scene, not an extra scene. Its time range, action and dialogue must match word-for-word.
- Count spoken words in the hook and timed script dialogue, including the CTA once only. Keep within the original target of ${wordTargets[duration]} words and a natural speaking pace.
- Return the complete corrected advertisement, not an audit report. Do not add a separate explanation.`;

    const auditResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are a meticulous UGC claims-compliance editor and production-script QA lead. Never invent product facts. Follow the supplied evidence exactly." }] },
        contents: [{ role: "user", parts: [{ text: auditPrompt }] }],
        generationConfig: { temperature: 0.2, topP: 0.8, maxOutputTokens: 8192 },
      }),
    });
    if (!auditResponse.ok) {
      // Keep the usable first draft if the optional QA pass is temporarily unavailable.
      return reply({ error: "The script was drafted, but its final claims and timeline review could not be completed. Please try again so we can return a checked script." }, 502);
    }
    const audited = await auditResponse.json();
    const auditedCandidate = audited?.candidates?.[0];
    const auditedContent = (auditedCandidate?.content?.parts || [])
      .filter((part: any) => typeof part.text === "string")
      .map((part: any) => part.text)
      .join("\n")
      .trim();
    if (auditedCandidate?.finishReason === "MAX_TOKENS" || !auditedContent) {
      return reply({ error: "The final claims and timeline review was incomplete. Please try generating the script again." }, 502);
    }

    const violations = findUnsupportedClaims(auditedContent, product);
    if (violations.length) {
      const repairPrompt = `Repair this complete UGC advertisement. The supplied product brief is the ONLY evidence. Remove the following unsupported claims completely from dialogue, visuals, overlays, creator notes and editing notes: ${violations.join("; ")}.
Do not merely soften them with "helps", "may", "designed to" or "with consistent use". Do not ask for confirmation of claims you have removed. Replace unsupported visuals with neutral, filmable product shots. Keep the requested runtime, complete timeline, hook once, final CTA and matching CTA reference. Keep every remaining product assertion explicitly supported by the brief. Return only the complete corrected script.

PRODUCT BRIEF:
${product}

DRAFT:
${auditedContent}`;
      const repairResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST",
        headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: "You are a strict claims-compliance repair editor. Unsupported claims must be removed, not rephrased. Never invent product facts." }] },
          contents: [{ role: "user", parts: [{ text: repairPrompt }] }],
          generationConfig: { temperature: 0.1, topP: 0.7, maxOutputTokens: 8192 },
        }),
      });
      if (!repairResponse.ok) {
        return reply({ error: "The script failed its final evidence check. Please try again; an unchecked script was blocked." }, 502);
      }
      const repaired = await repairResponse.json();
      const repairedCandidate = repaired?.candidates?.[0];
      const repairedContent = (repairedCandidate?.content?.parts || [])
        .filter((part: any) => typeof part.text === "string")
        .map((part: any) => part.text)
        .join("\n")
        .trim();
      if (repairedCandidate?.finishReason === "MAX_TOKENS" || !repairedContent) {
        return reply({ error: "The script could not pass its final evidence check. Please try again." }, 502);
      }
      const remaining = findUnsupportedClaims(repairedContent, product);
      if (remaining.length) {
        return reply({ error: "The AI included product claims that are not supported by your brief (" + remaining.join(", ") + "). The script was blocked rather than showing you unverified advertising claims. Add evidence for those claims or generate again." }, 422);
      }
      return reply({ content: repairedContent, qualityChecked: true, evidenceChecked: true });
    }
    return reply({ content: auditedContent, qualityChecked: true, evidenceChecked: true });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Script generation failed." }, 500);
  }
});
