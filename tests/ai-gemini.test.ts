import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const reply = (obj: unknown, finishReason = "STOP") =>
  new Response(JSON.stringify({ modelVersion: "gemini-helium", candidates: [{ finishReason, content: { parts: [{ thought: true, text: "thinking…" }, { text: JSON.stringify(obj) }] } }] }), { status: 200 });

describe("Gemini as the AI", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is switched on by GEMINI_API_KEY alone", async () => {
    const { aiEnabled } = await import("@/services/ai");
    expect(aiEnabled()).toBe(true);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(aiEnabled()).toBe(false);
  });

  it("checks a proof photo: sends the image and a JSON schema, reads the answer", async () => {
    fetchMock.mockResolvedValueOnce(reply({ verdict: "matches", confidence: 0.9, seen: "An LED bulb box.", reason: "It shows a 9 W LED bulb.", looksReused: false, aiMade: false, detail: "9 W" }));
    const { checkTaskPhoto } = await import("@/services/ai");
    const out = await checkTaskPhoto("led-swap", "Swap to LED", "data:image/jpeg;base64,AAAA");
    expect(out?.verdict).toBe("matches");
    expect(out?.model).toBe("gemini-helium");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/models/gemini-helium:generateContent");
    expect(init.headers["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0].inlineData).toEqual({ mimeType: "image/jpeg", data: "AAAA" });
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema.properties.verdict.enum).toEqual(["matches", "unclear", "does_not_match"]);
    expect(body.generationConfig.responseJsonSchema.$schema).toBeUndefined();
    expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe("minimal");
  });

  it("returns null (falls back) on a safety block, an error or a bad answer", async () => {
    const { readLpgSms } = await import("@/services/ai");
    fetchMock.mockResolvedValueOnce(reply({}, "SAFETY"));
    expect(await readLpgSms("Your Indane refill is booked", "2026-12-25")).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("quota", { status: 429 }));
    expect(await readLpgSms("Your Indane refill is booked", "2026-12-25")).toBeNull();
    fetchMock.mockResolvedValueOnce(reply({ isGasSms: "yes" }));
    expect(await readLpgSms("Your Indane refill is booked", "2026-12-25")).toBeNull();
  });
});
