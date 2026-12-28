// The picture printed on a side of a figure (face-print.ts): the Kuedro logo, a text or an uploaded image, moved and resized as asked.
// print-decals.ts puts it on the pieces, print-pads.ts shows it flat.
import type { Print, PrintedSide } from "./face-print.js";
import { LOGO_IMAGE } from "./material.js";
import { loadPrintImage } from "./print-images.js";

const PIXELS = 1024; // the longer side of a picture
const MARGIN = 0.06; // left blank round the picture, as a share of the shorter side

let logoImage: Promise<HTMLImageElement> | null = null;
const loadLogo = () => (logoImage ??= new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => { logoImage = null; no(new Error("logo not loaded")); };
  img.src = LOGO_IMAGE;
}));

/** The logo as large as it fits, repeated along a side at least twice as long as it is high. */
function drawLogo(g: CanvasRenderingContext2D, w: number, h: number, img: HTMLImageElement) {
  const short = Math.min(w, h), copies = Math.floor(Math.max(w, h) / short), size = short * (1 - 2 * MARGIN);
  for (let i = 0; i < copies; i++) {
    const along = (i + 0.5) / copies;
    g.drawImage(img, (w >= h ? along * w : w / 2) - size / 2, (w >= h ? h / 2 : along * h) - size / 2, size, size);
  }
}

/** The words in these many lines, of about the same length. */
function wrap(words: string[], lines: number): string[] {
  const target = words.join(" ").length / lines, out: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && out.length < lines - 1 && line.length + 1 + w.length / 2 > target) { out.push(line); line = w; }
    else line = line ? line + " " + w : w;
  }
  return [...out, line];
}

/** The text in the number of lines that lets it be largest. */
function drawText(g: CanvasRenderingContext2D, w: number, h: number, text: string) {
  const font = (px: number) => `800 ${px}px system-ui, "Segoe UI", Roboto, Arial, sans-serif`;
  const LINE = 1.05, pad = Math.min(w, h) * MARGIN, words = text.split(" ");
  g.font = font(100);
  const best = words.map((_, i) => {
    const lines = wrap(words, i + 1), wide = Math.max(...lines.map((l) => g.measureText(l).width)) / 100;
    return { lines, size: Math.min((w - 2 * pad) / wide, (h - 2 * pad) / (lines.length * LINE)) };
  }).reduce((a, b) => (b.size > a.size ? b : a));
  g.font = font(best.size);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  best.lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (best.lines.length - 1) / 2) * best.size * LINE));
}

/** An uploaded image, whole, as large as it fits. */
function drawImage(g: CanvasRenderingContext2D, w: number, h: number, img: HTMLImageElement) {
  const pad = Math.min(w, h) * MARGIN, k = Math.min((w - 2 * pad) / img.naturalWidth, (h - 2 * pad) / img.naturalHeight);
  g.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
}

/** One picture on its side, whose longer side has so many pixels: an image in its colours, the others in white (who shows them gives the colour). */
export async function picture({ width, height }: PrintedSide, { text, image, place }: Print, pixels = PIXELS): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas"), k = pixels / Math.max(width, height);
  const img = image ? await loadPrintImage(image) : text ? null : await loadLogo();
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const g = canvas.getContext("2d")!, w = canvas.width, h = canvas.height;
  g.translate(w * (0.5 + place.x / 100), h * (0.5 - place.y / 100));
  g.rotate((place.turn * Math.PI) / 180);
  g.scale(place.zoom / 100, place.zoom / 100);
  g.translate(-w / 2, -h / 2);
  if (!img) drawText(g, w, h, text);
  else (image ? drawImage : drawLogo)(g, w, h, img);
  return canvas;
}
