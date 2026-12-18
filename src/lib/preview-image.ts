"use client";

const W = 720;
const H = 450;
const MAX_BYTES = 380 * 1024;

/**
 * Turns a capture of the 3D view (PNG with a transparent background) into a small card picture:
 * crops to the visible model, centers it on a 16:10 transparent canvas and encodes it as WebP.
 */
export async function makePreview(pngDataUrl: string): Promise<string | null> {
  const img = new Image();
  img.src = pngDataUrl;
  await img.decode();
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  const sg = src.getContext("2d", { willReadFrequently: true });
  if (!sg || !img.width || !img.height) return null;
  sg.drawImage(img, 0, 0);
  const { data } = sg.getImageData(0, 0, img.width, img.height);
  // Column and row counts of model pixels; trimming a little from each side ignores stray small parts
  const cols = new Uint32Array(img.width), rows = new Uint32Array(img.height);
  let total = 0;
  for (let y = 0; y < img.height; y += 2) {
    for (let x = 0; x < img.width; x += 2) {
      if (data[(y * img.width + x) * 4 + 3] > 12) {
        cols[x]++;
        rows[y]++;
        total++;
      }
    }
  }
  if (!total) return null; // nothing drawn yet
  const cut = total * 0.004;
  const edge = (h: Uint32Array, fromEnd: boolean) => {
    let sum = 0;
    for (let i = 0; i < h.length; i++) {
      const j = fromEnd ? h.length - 1 - i : i;
      sum += h[j];
      if (sum > cut) return j;
    }
    return fromEnd ? h.length - 1 : 0;
  };
  const x0 = edge(cols, false), x1 = edge(cols, true), y0 = edge(rows, false), y1 = edge(rows, true);
  const bw = x1 - x0 + 2, bh = y1 - y0 + 2;
  const pad = 0.08;
  // Safari cannot encode WebP and falls back to PNG, which is larger: shrink until it fits
  for (const scale of [1, 0.8, 0.62, 0.5]) {
    const w = Math.round(W * scale), h = Math.round(H * scale);
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const og = out.getContext("2d");
    if (!og) return null;
    og.imageSmoothingQuality = "high";
    const k = Math.min((w * (1 - 2 * pad)) / bw, (h * (1 - 2 * pad)) / bh);
    og.drawImage(src, x0, y0, bw, bh, (w - bw * k) / 2, (h - bh * k) / 2, bw * k, bh * k);
    for (const q of [0.88, 0.75, 0.6]) {
      const url = out.toDataURL("image/webp", q);
      if (!url.startsWith("data:image/webp")) break;
      if (url.length * 0.75 < MAX_BYTES) return url;
    }
    const png = out.toDataURL("image/png");
    if (png.length * 0.75 < MAX_BYTES) return png;
  }
  return null;
}
