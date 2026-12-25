import "server-only";
import { ApiError } from "@/lib/api";
import { dataUrlBytes, findImageMarkers } from "@/lib/images/ai-markers";
import { hammingHex } from "@/lib/calculations/odometer";

/**
 * Checks every proof photo gets before the AI looks at it: no AI-made pictures, and no photo sent before.
 *
 * - The app takes photos with the live camera only. When a phone cannot do that, the original file is searched in the
 *   browser for AI and editing labels before it is shrunk (shrinking drops them), and the result comes with the photo.
 * - What arrives is searched again here, in case it was sent straight to the API.
 * - The repeat check uses a 64-bit picture hash, worked out here from the photo itself when the server can.
 */

/** What the browser found in the original file. */
export interface PhotoForensics {
  /** "camera": taken with the live camera in the app. "file": a file from the phone's camera app or storage. */
  source: "camera" | "file";
  ai: string[];
  edited: string[];
}

/** At most this many bits apart: the same picture, re-saved or resized. */
export const SAME_PICTURE_BITS = 5;
/** At most this many bits apart: very like an earlier photo. */
export const LOOK_ALIKE_BITS = 10;

/** Refuses a picture that is labelled as AI-made, and says whether it was edited. */
export function guardAgainstAi(image: string, forensics?: PhotoForensics): { edited: string[] } {
  const bytes = dataUrlBytes(image);
  const here = bytes ? findImageMarkers(bytes) : { ai: [], edited: [] };
  const ai = [...new Set([...(forensics?.ai ?? []), ...here.ai])];
  if (ai.length > 0) throw new ApiError(422, `This picture carries ${ai[0]}, so it looks made by AI. Please take a real photo with the camera.`);
  return { edited: [...new Set([...(forensics?.edited ?? []), ...here.edited])] };
}

/**
 * The picture's 64-bit difference hash, worked out on the server with sharp when it is installed (it ships with
 * Next.js). Falls back to the hash the browser sent.
 */
export async function pictureHash(image: string, fromBrowser?: string): Promise<string | undefined> {
  const bytes = dataUrlBytes(image);
  if (bytes) {
    try {
      const sharp = (await import("sharp")).default;
      const px = await sharp(bytes).flatten({ background: "#ffffff" }).greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
      if (px.length >= 72) {
        let hex = "";
        for (let y = 0; y < 8; y++) {
          let byte = 0;
          for (let x = 0; x < 8; x++) byte = (byte << 1) | (px[y * 9 + x] > px[y * 9 + x + 1] ? 1 : 0);
          hex += byte.toString(16).padStart(2, "0");
        }
        return hex;
      }
    } catch {
      // sharp is not installed here: use the browser's hash.
    }
  }
  return fromBrowser && /^[0-9a-f]{16}$/i.test(fromBrowser) ? fromBrowser.toLowerCase() : undefined;
}

/** The closest earlier photo by hash, with how many bits apart it is. */
export function closestPicture<T extends { fingerprint?: string }>(hash: string | undefined, earlier: T[]): { item: T; bits: number } | null {
  if (!hash) return null;
  let best: { item: T; bits: number } | null = null;
  for (const item of earlier) {
    if (!item.fingerprint) continue;
    const bits = hammingHex(item.fingerprint, hash);
    if (!best || bits < best.bits) best = { item, bits };
  }
  return best;
}
