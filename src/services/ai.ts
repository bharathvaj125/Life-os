import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { AiPhotoCheck, VehicleKind } from "@/types";

/**
 * Claude in LiFE-OS: it looks at proof photos before an administrator does, and writes personal suggestions from
 * the home's own figures. It is switched on by ANTHROPIC_API_KEY on the server; without it the app works as before
 * (photos go straight to the administrator, suggestions come from the built-in calculator).
 *
 * Claude never decides points on its own. A photo it is sure is wrong is turned back at once with the reason, so
 * the household can send a better one; every other photo still goes to a person, with Claude's notes beside it.
 */

const MODEL = "claude-opus-5-5";
/** Fallback model chosen by the API if Claude Opus 5.5 declines a request (server-side fallbacks, beta). */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** A photo check must not keep the household waiting long; past this the photo goes to a person unchecked. */
const PHOTO_TIMEOUT_MS = 25_000;

export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic({ maxRetries: 1 }));

/** What Claude should see in the photo for each proof task. */
const LOOK_FOR: Record<string, string> = {
  "led-swap": "LED bulbs or LED tube lights: either fitted and switched on in a home, or their retail box showing 'LED' and the wattage. Old incandescent bulbs, CFL spirals or plain fluorescent tubes do not count.",
  "bee-appliance": "A BEE (Bureau of Energy Efficiency, India) star label on an appliance such as a fridge, AC, fan or washing machine. Count the filled stars; it should be 5 stars. Read the brand and model if visible.",
  "bldc-fan": "A BLDC ceiling fan: its box, its label, or the fan fitted with a BLDC-style motor housing. Look for the words 'BLDC' or 'Brushless DC', a BEE star label, and a power rating of about 26 to 35 W. An ordinary 70 to 80 W induction fan does not count.",
  "solar-water-heater": "A solar water heater on a roof: evacuated glass tubes or a flat collector panel joined to an insulated water tank. Solar PV panels for electricity are a different thing and do not count here.",
  "solar-installed": "Rooftop solar PV: panels on a roof, or the solar inverter or its display. Read the system size in kW or the panel wattage if it is visible.",
};

const photoSchema = z.object({
  verdict: z.enum(["matches", "unclear", "does_not_match"]).describe("Does the photo show what the task asks for?"),
  confidence: z.number().describe("0 to 1: how sure you are of the verdict."),
  seen: z.string().describe("One short sentence: what the photo actually shows."),
  reason: z.string().describe("One short sentence in simple English for the household: why it matches, or what a better photo would show."),
  looksReused: z.boolean().describe("True if it looks like a photo of a screen, a printed picture, a catalogue or internet image, or a screenshot, rather than a real photo taken in the home."),
  detail: z.string().describe("A useful detail you can read, such as the star rating, wattage, brand or system size in kW. Empty if none."),
});

const odometerSchema = z.object({
  readable: z.boolean().describe("True if an odometer (total km) is clearly visible and readable."),
  odometerKm: z.number().describe("The total distance shown on the odometer, in km. 0 if it cannot be read. Ignore trip meters (TRIP A/B)."),
  confidence: z.number().describe("0 to 1: how sure you are of the number."),
  seen: z.string().describe("One short sentence: what the photo shows."),
  looksReused: z.boolean().describe("True if it looks like a photo of a screen, a screenshot or an internet image."),
});

function imageBlock(dataUrl: string): Anthropic.Beta.BetaImageBlockParam | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  return { type: "image", source: { type: "base64", media_type: m[1] as "image/jpeg" | "image/png" | "image/webp", data: m[2] } };
}

const SYSTEM =
  "You check proof photos for LiFE-OS, a Tamil Nadu home-energy app that rewards real carbon cuts. Households send a photo to prove a change they made. " +
  "Judge only what is visible. Be fair to ordinary phone photos: dim, tilted or partly cropped photos are fine if the thing is recognisable. " +
  "Say does_not_match only when the photo clearly shows something else, or shows nothing relevant. When unsure, say unclear. Never guess numbers you cannot read.";

/** Claude's view of a task proof photo, or null when AI is off or the check failed (the photo then goes to a person as before). */
export async function checkTaskPhoto(taskId: string, taskTitle: string, dataUrl: string): Promise<AiPhotoCheck | null> {
  const lookFor = LOOK_FOR[taskId];
  const image = imageBlock(dataUrl);
  if (!aiEnabled() || !lookFor || !image) return null;
  try {
    const res = await claude().beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 2000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(photoSchema) },
        system: SYSTEM,
        messages: [{ role: "user", content: [image, { type: "text", text: `Task: "${taskTitle}". The photo should show: ${lookFor}` }] }],
      },
      { timeout: PHOTO_TIMEOUT_MS },
    );
    const out = res.stop_reason === "refusal" ? null : res.parsed_output;
    if (!out) return null;
    return { kind: "task", verdict: out.verdict, confidence: clamp01(out.confidence), seen: out.seen.slice(0, 300), reason: out.reason.slice(0, 300), looksReused: out.looksReused, detail: out.detail.slice(0, 120) || undefined, model: res.model, checkedAt: new Date().toISOString() };
  } catch (e) {
    logAiError("photo check", e);
    return null;
  }
}

/** Claude reads the odometer and compares it with the number the household typed. */
export async function checkOdometerPhoto(vehicle: VehicleKind, typedKm: number, dataUrl: string): Promise<AiPhotoCheck | null> {
  const image = imageBlock(dataUrl);
  if (!aiEnabled() || !image) return null;
  try {
    const res = await claude().beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 2000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(odometerSchema) },
        system: SYSTEM,
        messages: [{ role: "user", content: [image, { type: "text", text: `This should be the odometer of a ${vehicle === "car" ? "car" : "scooter or motorbike"}. Read the total km shown.` }] }],
      },
      { timeout: PHOTO_TIMEOUT_MS },
    );
    const out = res.stop_reason === "refusal" ? null : res.parsed_output;
    if (!out) return null;
    const read = Math.round(out.odometerKm);
    // Within 1% (or 5 km), the typed number matches what Claude read.
    const close = out.readable && read > 0 && Math.abs(read - typedKm) <= Math.max(5, typedKm * 0.01);
    const verdict: AiPhotoCheck["verdict"] = !out.readable ? "unclear" : close ? "matches" : "does_not_match";
    const reason = !out.readable
      ? "The odometer is hard to read. A sharp photo of the whole km display helps."
      : close
        ? `The odometer shows about ${read.toLocaleString("en-IN")} km, the same as you typed.`
        : `The photo seems to show ${read.toLocaleString("en-IN")} km, but you typed ${typedKm.toLocaleString("en-IN")} km. Check the number and try again.`;
    return { kind: "odometer", verdict, confidence: clamp01(out.confidence), seen: out.seen.slice(0, 300), reason, looksReused: out.looksReused, detail: out.readable ? `${read} km` : undefined, model: res.model, checkedAt: new Date().toISOString() };
  } catch (e) {
    logAiError("odometer check", e);
    return null;
  }
}

/** True when Claude is sure enough that the photo is wrong to send it back straight away. */
export const clearlyWrong = (c: AiPhotoCheck | null) => Boolean(c && ((c.verdict === "does_not_match" && c.confidence >= 0.85) || (c.looksReused && c.confidence >= 0.9)));

const suggestionSchema = z.object({
  summary: z.string().describe("Two short sentences in simple English: where this home's carbon comes from and the single best next step."),
  tips: z
    .array(
      z.object({
        title: z.string().describe("A short action, at most 8 words."),
        why: z.string().describe("One or two sentences for this home, using its own figures."),
        cutId: z.string().describe("The id of the cut from the list this tip is based on, or empty if it is a no-cost habit not in the list."),
        firstStep: z.string().describe("What to do this week, in one sentence."),
      }),
    )
    .describe("3 to 5 tips, biggest carbon cut first."),
});

export type AiSuggestions = z.infer<typeof suggestionSchema> & { model: string };

/**
 * Personal suggestions written from the home's own facts and the calculator's ranked cuts. Claude is told to use
 * only the numbers it is given, so every kg and rupee shown still comes from the app's published method.
 */
export async function suggestFor(facts: Record<string, unknown>): Promise<AiSuggestions | null> {
  if (!aiEnabled()) return null;
  try {
    const res = await claude().beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 4000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(suggestionSchema) },
        system:
          "You are the LiFE-OS energy coach for homes in Tamil Nadu. Write for an ordinary family, in plain, friendly English with short sentences. " +
          "Use only the facts and numbers given to you: never invent kg, kWh, rupee or subsidy figures, and never promise a saving the facts do not show. " +
          "Prefer changes that cut the most CO₂ for this home, and mention cost and payback where the facts give them. If the bill is inside the free units, say solar will not lower the bill much yet.",
        messages: [{ role: "user", content: `Facts about this home, as JSON:\n${JSON.stringify(facts)}` }],
      },
      { timeout: 45_000 },
    );
    const out = res.stop_reason === "refusal" ? null : res.parsed_output;
    return out ? { ...out, tips: out.tips.slice(0, 5), model: res.model } : null;
  } catch (e) {
    logAiError("suggestions", e);
    return null;
  }
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

function logAiError(what: string, e: unknown) {
  if (e instanceof Anthropic.APIError) console.warn(`[ai] ${what} failed: ${e.status} ${e.message.slice(0, 200)}`);
  else console.warn(`[ai] ${what} failed: ${e instanceof Error ? e.message : String(e)}`);
}
