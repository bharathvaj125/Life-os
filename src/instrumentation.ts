/**
 * Runs once when the server starts. On Render's free plan a server with no visitors for 15 minutes is put to
 * sleep, and the next visitor waits about a minute for it to wake. Supabase's free plan also pauses a database
 * nobody uses for a week. So the server opens its own public health page every 10 minutes, which counts as a
 * visit and runs one small query. Render sets RENDER_EXTERNAL_URL; locally nothing happens.
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const base = process.env.RENDER_EXTERNAL_URL;
  if (!base || process.env.KEEP_AWAKE === "off") return;
  const ping = () => fetch(`${base}/api/v1/health`, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
  setInterval(ping, 10 * 60_000).unref();
}
