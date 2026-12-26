/**
 * Shrinks a photo in the browser to a JPEG of at most `maxSide` pixels on its longest side, so a 6 MB phone
 * picture becomes roughly 100 KB before it is sent. Browser only. Re-drawing also drops the photo's location
 * and camera metadata, which we do not want to hold.
 */
export async function shrinkToJpeg(file: File, maxSide = 1000, quality = 0.75): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}

/** Most characters a proof photo may have as a data URL; the server refuses more (MAX_PROOF_CHARS is 450,000). */
const PAIR_MAX_CHARS = 430_000;

/**
 * Joins a before photo and an after photo side by side into one JPEG, with BEFORE and AFTER written on them, so the
 * AI and a reviewer see the change in one picture. Each photo is fitted into 900 x 750 pixels. Browser only.
 */
export async function joinBeforeAfter(before: string, after: string): Promise<string> {
  const load = async (src: string) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  };
  const [a, b] = await Promise.all([load(before), load(after)]);
  const fit = (img: HTMLImageElement) => {
    const s = Math.min(1, 750 / img.naturalHeight, 900 / img.naturalWidth);
    return { w: Math.max(1, Math.round(img.naturalWidth * s)), h: Math.max(1, Math.round(img.naturalHeight * s)) };
  };
  const fa = fit(a);
  const fb = fit(b);
  const gap = 10;
  const canvas = document.createElement("canvas");
  canvas.width = fa.w + gap + fb.w;
  canvas.height = Math.max(fa.h, fb.h);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(a, 0, 0, fa.w, fa.h);
  ctx.drawImage(b, fa.w + gap, 0, fb.w, fb.h);
  const label = (text: string, x: number) => {
    ctx.font = "bold 26px sans-serif";
    const w = ctx.measureText(text).width + 24;
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(x + 10, 10, w, 40);
    ctx.fillStyle = "#fff";
    ctx.fillText(text, x + 22, 40);
  };
  label("BEFORE", 0);
  label("AFTER", fa.w + gap);
  for (const q of [0.8, 0.7, 0.6, 0.5]) {
    const out = canvas.toDataURL("image/jpeg", q);
    if (out.length <= PAIR_MAX_CHARS) return out;
  }
  return canvas.toDataURL("image/jpeg", 0.4);
}

/**
 * A 64-bit "difference hash" of a photo as 16 hex characters. Two copies of the same photo, even resized or
 * re-saved, give nearly the same hash, so the server can refuse a photo that was already sent. Browser only.
 */
export async function photoFingerprint(dataUrl: string): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 9;
  canvas.height = 8;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(img, 0, 0, 9, 8);
  const px = ctx.getImageData(0, 0, 9, 8).data;
  const grey = (x: number, y: number) => {
    const i = (y * 9 + x) * 4;
    return px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
  };
  let hex = "";
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (grey(x, y) > grey(x + 1, y) ? 1 : 0);
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}
