// The picture of one moment: the recording placed in the chosen shape, and the subtitle on it.
import type { Cue } from "./cues.ts";
import { drawCornerName, drawDarkening, drawSubtitle, lineRuler, type Look } from "./look.ts";

export type Ratio = "asli" | "16:9" | "9:16" | "1:1" | "4:5";
export interface Framing { ratio: Ratio; fit: "pas" | "penuh"; /** which part stays when cropped, 0 to 100 from the left and from the top */ x: number; y: number; /** 1 fills the frame exactly */ zoom: number; blur: boolean }
export const DEFAULT_FRAMING: Framing = { ratio: "asli", fit: "penuh", x: 50, y: 50, zoom: 1, blur: true };
export const RATIOS: { id: Ratio; size: [number, number]; use: string }[] = [
  { id: "16:9", size: [1920, 1080], use: "YouTube" },
  { id: "9:16", size: [1080, 1920], use: "Reels, Shorts, TikTok" },
  { id: "1:1", size: [1080, 1080], use: "Instagram persegi" },
  { id: "4:5", size: [1080, 1350], use: "Feed Instagram" },
];
export type Size = [number, number];
/** H.264 needs even sides. Sound alone has no shape of its own. */
export const sizeOf = (ratio: Ratio, source: Size | null): Size => RATIOS.find((r) => r.id === ratio)?.size ?? (source ? [source[0] & ~1, source[1] & ~1] : [1920, 1080]);

/** Apps lay their buttons over the edges of upright videos. Shares of the width and height; an estimate for all of them. */
export const SAFE = { top: 0.12, bottom: 0.2, left: 0.06, right: 0.12 };
export const isUpright = ([w, h]: Size) => h / w > 1.6;
// Upright videos are watched on a phone, where the same share of the width would be too small to read.
export const UPRIGHT = 1.35;
const EVEN = { top: 0.07, bottom: 0.07, left: 0.07, right: 0.07 };

export const autoY = (video: boolean) => (video ? 100 : 50);

type Ctx = CanvasRenderingContext2D;
type Draw = (ctx: Ctx, x: number, y: number, w: number, h: number) => void;
let small: HTMLCanvasElement | null = null;

export function composeFrame(ctx: Ctx, out: Size, source: { size: Size; draw: Draw } | null, cue: Cue | undefined, time: number, look: Look, framing: Framing, corner = "") {
  const [W, H] = out;
  ctx.save(); ctx.fillStyle = look.background; ctx.fillRect(0, 0, W, H);
  if (source) {
    const [w, h] = source.size, pas = Math.min(W / w, H / h), fill = Math.max(W / w, H / h);
    const put = (c: Ctx, scale: number, CW: number, CH: number, x: number, y: number) => source.draw(c, (CW - w * scale) * x, (CH - h * scale) * y, w * scale, h * scale);
    if (framing.fit === "pas" && framing.blur && fill / pas > 1.01) {
      // Shrinking and enlarging is a blur that every browser has, at hardly any cost.
      small ??= document.createElement("canvas");
      const k = 28 / Math.min(W, H), sw = Math.round(W * k), sh = Math.round(H * k);
      if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; }
      put(small.getContext("2d")!, fill * k, sw, sh, 0.5, 0.5);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(small, 0, 0, W, H);
      ctx.fillStyle = "rgba(0,0,0,.38)"; ctx.fillRect(0, 0, W, H);
    }
    if (framing.fit === "pas") put(ctx, pas, W, H, 0.5, 0.5); else put(ctx, fill * framing.zoom, W, H, framing.x / 100, framing.y / 100);
  }
  ctx.restore();
  const upright = isUpright(out), inset = upright ? SAFE : EVEN, y = look.place ?? autoY(!!source), sized = upright ? { ...look, arabicSize: look.arabicSize * UPRIGHT, meaningSize: look.meaningSize * UPRIGHT, secondSize: look.secondSize * UPRIGHT } : look;
  if (source && look.darkening) drawDarkening(ctx, look, y, W, H);
  if (corner && look.namePlace === "corner") drawCornerName(ctx, corner, sized, W, H, inset);
  if (cue) drawSubtitle(ctx, cue, time, sized, W, H, inset, y);
}
/** What `cuesOf` needs to know how much fits on a line. */
export function rulerFor(look: Look, out: Size) {
  const upright = isUpright(out), { left, right } = upright ? SAFE : EVEN;
  return lineRuler(look, out[0] * (1 - left - right), (Math.min(...out) / 100) * (upright ? UPRIGHT : 1));
}
