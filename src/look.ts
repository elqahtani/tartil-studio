import type { Cue, Length, Ruler } from "./cues.ts";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** The part of the picture to keep clear at each side, as shares (0..1) of its width or height. */
export interface Inset { top: number; right: number; bottom: number; left: number }

/** All sizes are in hundredths of the picture's shorter side, colours are `#rrggbb`. */
export interface Look {
  arabicFont: string;
  /** 3..15 */ arabicSize: number;
  arabicColour: string;
  meaningFont: string;
  /** 1.5..8 */ meaningSize: number;
  meaningColour: string;
  meaningBold: boolean;
  meaningCapitals: boolean;
  /** 1..6 */ secondSize: number;
  secondColour: string;
  nameColour: string;
  namePlace: "below" | "corner";
  numberStyle: "brackets" | "circle";
  /** 0 (top of the free area)..100 (bottom), or null: the caller decides */ place: number | null;
  /** How much of the free width lines may use, 40..100 percent */ width: number;
  backing: "outline" | "panel" | "none";
  /** What shows outside the letters, 0..1 (hundredths) */ outlineWidth: number;
  outlineColour: string;
  /** Strength 0..1, belongs to the outline */ shadow: number;
  panelColour: string;
  /** 0..1 */ panelOpacity: number;
  /** Radius of the corners, 0..6 (hundredths) */ panelRoundness: number;
  /** Strength at the edge, 0..1 */ darkening: number;
  darkeningColour: string;
  wordColoured: boolean;
  wordColour: string;
  /** Behind the text when there is no picture */ background: string;
}

export const DEFAULT_LOOK: Look = {
  arabicFont: "Mushaf Madinah", arabicSize: 7.5, arabicColour: "#ffffff",
  meaningFont: "Inter", meaningSize: 3.2, meaningColour: "#ffffff", meaningBold: false, meaningCapitals: false,
  secondSize: 2.3, secondColour: "#f5cf4d",
  nameColour: "#ffffff", namePlace: "below", numberStyle: "brackets",
  place: null, width: 100,
  backing: "outline", outlineWidth: 0.22, outlineColour: "#000000", shadow: 0.6,
  panelColour: "#0b0f14", panelOpacity: 0.6, panelRoundness: 2,
  darkening: 0.35, darkeningColour: "#000000",
  wordColoured: false, wordColour: "#f5cf4d",
  background: "#10161d",
};

export interface ArabicFont {
  name: string;
  /** Size factor that makes it look as large as Amiri */ scale: number;
  /** Height of a line, in multiples of the evened-out size */ lineHeight: number;
  /** Another name the same font is installed under */ installedAs?: string;
}
export const ARABIC_FONTS: ArabicFont[] = [
  { name: "Mushaf Madinah", scale: 1.05, lineHeight: 1.75, installedAs: "kfgqpc_hafs_v3" },
  { name: "Amiri", scale: 1, lineHeight: 1.75 },
  { name: "Amiri Quran", scale: 0.95, lineHeight: 2.05 },
  { name: "Scheherazade New", scale: 1.08, lineHeight: 1.75 },
  { name: "Noto Naskh Arabic", scale: 0.92, lineHeight: 1.85 },
  { name: "Lateef", scale: 1.3, lineHeight: 1.45 },
];
export const LATIN_FONTS: string[] = ["Inter", "Lora", "Montserrat", "Oswald", "Plus Jakarta Sans", "Poppins"];

export function arabicFontOf(look: Look): ArabicFont {
  return ARABIC_FONTS.find((f) => f.name === look.arabicFont) ?? ARABIC_FONTS.find((f) => f.name === "Amiri")!;
}

const family = (...names: (string | undefined)[]) => names.filter((n) => n !== undefined).map((n) => JSON.stringify(n)).join(", ");
const latinFamily = (look: Look) => `${family(look.meaningFont)}, system-ui, sans-serif`;

/** `px` is the size the user chose; the font's own evening out is applied here. */
export function arabicFont(look: Look, px: number): string {
  const f = arabicFontOf(look);
  return `400 ${px * f.scale}px ${family(f.name, f.installedAs, "Amiri", "Scheherazade New", "Noto Naskh Arabic")}, serif`;
}
export const meaningFont = (look: Look, px: number): string => `${look.meaningBold ? 700 : 400} ${px}px ${latinFamily(look)}`;
export const secondFont = (look: Look, px: number): string => `italic 400 ${px}px ${latinFamily(look)}`;

export type StyleLook = Omit<Look, "place" | "width" | "background">;
export interface Style { name: string; look: StyleLook; length?: Partial<Length>; english?: true }

const { place: _place, width: _width, background: _background, ...base } = DEFAULT_LOOK;
export const STYLES: Style[] = [
  {
    name: "Studio", length: { by: "baris", minSeconds: 1 }, english: true,
    look: {
      ...base, meaningBold: true, outlineWidth: 0, shadow: 0.3,
      darkening: 0.88, darkeningColour: "#040a18", namePlace: "corner", numberStyle: "circle",
    },
  },
  {
    name: "Film", length: { by: "baris", minSeconds: 1 },
    look: {
      ...base, arabicFont: "Scheherazade New", arabicSize: 6.6, meaningSize: 4.2, secondSize: 2.8,
      outlineWidth: 0.14, shadow: 0.7, darkening: 0.2, namePlace: "corner", numberStyle: "circle",
    },
  },
  { name: "Bersih", look: { ...base } },
  {
    name: "Mushaf",
    look: {
      ...base, arabicFont: "Amiri Quran", arabicColour: "#f0cf85", meaningFont: "Lora", meaningColour: "#fbf1dc",
      secondColour: "#e3d3ae", nameColour: "#f0cf85", outlineWidth: 0.14, outlineColour: "#1f1404",
      darkening: 0.55, darkeningColour: "#1a1005", numberStyle: "circle", wordColour: "#ffffff",
    },
  },
  {
    name: "Tegas",
    look: {
      ...base, arabicFont: "Noto Naskh Arabic", arabicSize: 8, meaningFont: "Montserrat", meaningBold: true, meaningSize: 3.5,
      outlineWidth: 0.45, shadow: 0.8, wordColoured: true, wordColour: "#ffd21f",
    },
  },
  { name: "Kotak", look: { ...base, arabicFont: "Scheherazade New", backing: "panel", darkening: 0 } },
];

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

export function translucent(hex: string, alpha: number): string {
  return hex + Math.round(clamp(alpha, 0, 1) * 255).toString(16).padStart(2, "0");
}

const MIN_SCALE = 0.8;

export function layOutVerse(measure: (text: string) => number, text: string, mark: string, room: number): { lines: string[]; scale: number } {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: mark ? [mark] : [], scale: 1 };
  const plain = divider(measure, words);
  const unmarked = plain.divide(room);
  if (!mark) return { lines: unmarked, scale: 1 };

  const { divide, widths } = divider(measure, [...words.slice(0, -1), `${words.at(-1)} ${mark}`]);
  const marked = divide(room);
  // The mark may cost a line, or (with its word) be too wide for any line.
  const ending = measure(`${words.at(-1)} ${mark}`);
  if (marked.length <= unmarked.length && ending <= room) return { lines: marked, scale: 1 };

  // Shrinking by s is the same as a room of room / s: look for the narrowest one that saves the line.
  const widest = room / MIN_SCALE;
  const rooms = widths(widest).filter((w) => w > room && w >= ending).sort((a, b) => a - b);
  let low = 0, high = rooms.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (divide(rooms[middle]).length <= unmarked.length) high = middle; else low = middle + 1;
  }
  if (low < rooms.length) return { lines: divide(rooms[low]), scale: room / rooms[low] };
  if (ending > room && ending <= widest) return { lines: divide(ending), scale: room / ending };
  return { lines: marked, scale: 1 };
}

/** Divides the pieces over the fewest lines; of those ways, the one with the smallest sum of squared widths (the most even). */
function divider(measure: (text: string) => number, pieces: string[]) {
  const known = new Map<number, number>();
  const join = (from: number, to: number) => pieces.slice(from, to).join(" ");
  const width = (from: number, to: number) => {
    const key = from * (pieces.length + 1) + to;
    let w = known.get(key);
    if (w === undefined) known.set(key, (w = measure(join(from, to))));
    return w;
  };
  function divide(room: number): string[] {
    const best = [{ from: 0, lines: 0, cost: 0 }];
    for (let to = 1; to <= pieces.length; to++) {
      let choice = { from: 0, lines: Infinity, cost: Infinity };
      for (let from = to - 1; from >= 0; from--) {
        const w = width(from, to);
        if (w > room && from < to - 1) break;
        const lines = best[from].lines + 1, cost = best[from].cost + w * w;
        if (lines < choice.lines || (lines === choice.lines && cost < choice.cost)) choice = { from, lines, cost };
      }
      best.push(choice);
    }
    const lines: string[] = [];
    for (let to = pieces.length; to > 0; to = best[to].from) lines.unshift(join(best[to].from, to));
    return lines;
  }
  /** The widths of all possible lines up to a limit. */
  function widths(limit: number): number[] {
    const all: number[] = [];
    for (let from = 0; from < pieces.length; from++) {
      for (let to = from + 1; to <= pieces.length && width(from, to) <= limit; to++) all.push(width(from, to));
    }
    return all;
  }
  return { divide, widths };
}

// Distances in hundredths of the shorter side.
const PANEL_PAD_X = 2.6, PANEL_PAD_Y = 1.4;
const GAP_MEANING = 0.4, GAP_SECOND = 0.7, GAP_NAME = 1;
// What stays clear between the lowest Arabic stroke or mark and the line below it, outlines not counted.
const CLEAR_ARABIC = 0.5, CLEAR_LATIN = 1.2;
/** Height of tall Latin letters, as a share of the size. Fixed, so that the distance does not depend on the words. */
const LATIN_TOP = 0.76;
const LATIN_LINE = 1.3, NAME_SIZE = 0.8;

const usableWidth = (look: Look, line: number, unit: number) =>
  Math.max(1, line * look.width / 100 - (look.backing === "panel" ? 2 * PANEL_PAD_X * unit : 0));
const capitals = (look: Look, text: string) => look.meaningCapitals ? text.toLocaleUpperCase("id") : text;
const measurer = (ctx: Ctx) => (text: string) => ctx.measureText(text).width;

export function lineRuler(look: Look, line: number, unit: number): Ruler {
  const usable = usableWidth(look, line, unit);
  // A context for each font, as changing the font is the expensive part.
  const ruler = (font: string) => {
    const canvas = typeof OffscreenCanvas === "undefined" ? document.createElement("canvas") : new OffscreenCanvas(1, 1);
    const ctx = canvas.getContext("2d") as Ctx;
    ctx.font = font;
    return (text: string) => ctx.measureText(text).width / usable;
  };
  const meaning = ruler(meaningFont(look, look.meaningSize * unit));
  return {
    arabic: ruler(arabicFont(look, look.arabicSize * unit)),
    meaning: (text) => meaning(capitals(look, text)),
    second: ruler(secondFont(look, look.secondSize * unit)),
  };
}

interface Line {
  text: string; font: string; px: number; width: number;
  colour: "arabicColour" | "meaningColour" | "secondColour" | "nameColour";
  /** Of the baseline, from the top of the block */ y: number;
  /** Arabic only: index of the first word, and where words begin and end, from the right end of the line */
  words?: { first: number; edges: number[] };
}
interface Block { lines: Line[]; width: number; height: number }

function buildBlock(ctx: Ctx, cue: Cue, look: Look, room: number, unit: number): Block {
  const lines: Line[] = [];
  const measure = measurer(ctx);
  const outlines = look.backing === "outline" ? 2 * look.outlineWidth : 0;
  let y = 0, inkTop = 0, inkBottom = 0, arabicBottom = -Infinity;

  function add(texts: string[], font: string, px: number, lineHeight: number, colour: Line["colour"]) {
    ctx.font = font;
    const arabic = colour === "arabicColour", clear = ((arabic ? CLEAR_ARABIC : CLEAR_LATIN) + outlines) * unit;
    for (const text of texts) {
      const m = ctx.measureText(text);
      // The font's own height is centred in the line, as in CSS.
      const centred = y + (lineHeight + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      // Moving down what follows deep Arabic strokes makes the block grow: at the bottom of the picture only the Arabic rises.
      const baseline = Math.max(centred, arabicBottom + clear + (arabic ? m.actualBoundingBoxAscent : LATIN_TOP * px));
      y += baseline - centred;
      lines.push({ text, font, px, colour, width: m.width, y: baseline });
      inkTop = Math.min(inkTop, baseline - m.actualBoundingBoxAscent);
      inkBottom = Math.max(inkBottom, baseline + m.actualBoundingBoxDescent);
      if (arabic) arabicBottom = baseline + m.actualBoundingBoxDescent;
      y += lineHeight;
    }
  }
  /** The factor that makes a word too long for a line fit after all. */
  const fit = (texts: string[], scale = 1) => Math.min(scale, room / Math.max(1, ...texts.map(measure)));
  function addLatin(text: string, size: number, font: (look: Look, px: number) => string, gap: number, colour: Line["colour"]) {
    if (!text.trim()) return;
    if (y) y += gap * unit;
    ctx.direction = "ltr";
    ctx.font = font(look, size * unit);
    const texts = text.split("\n").flatMap((part) => layOutVerse(measure, part, "", room).lines);
    const px = size * unit * fit(texts);
    add(texts, font(look, px), px, px * LATIN_LINE, colour);
  }

  if (cue.arabic.trim()) {
    ctx.direction = "rtl";
    ctx.font = arabicFont(look, look.arabicSize * unit);
    const verse = layOutVerse(measure, cue.arabic, cue.number, room);
    const px = look.arabicSize * unit * fit(verse.lines, verse.scale), { scale, lineHeight } = arabicFontOf(look);
    add(verse.lines, arabicFont(look, px), px, px * scale * lineHeight, "arabicColour");
    if (look.wordColoured) {
      let first = 0;
      for (const line of lines) {
        const words = line.text.split(" ");
        line.words = { first, edges: wordEdges(measure, words, line) };
        first += words.length;
      }
    }
  }
  addLatin(capitals(look, cue.meaning), look.meaningSize, meaningFont, GAP_MEANING, "meaningColour");
  addLatin(cue.second, look.secondSize, secondFont, GAP_SECOND, "secondColour");
  if (look.namePlace === "below") addLatin(cue.reference, look.meaningSize * NAME_SIZE, meaningFont, GAP_NAME, "nameColour");

  // Tall marks may stick out of their line; they have to stay in the free area too.
  for (const line of lines) line.y -= inkTop;
  return { lines, width: Math.max(0, ...lines.map((l) => l.width)), height: Math.max(y, inkBottom) - inkTop };
}

/** The middles of the spaces between words; the outer edges leave space for strokes that stick out. */
function wordEdges(measure: (text: string) => number, words: string[], { width, px }: Line): number[] {
  const edges = [-px];
  for (let i = 1; i < words.length; i++) {
    edges.push((measure(words.slice(0, i).join(" ")) + width - measure(words.slice(i).join(" "))) / 2);
  }
  return [...edges, width + px];
}

const blocks = new Map<string, Block>();

/** The block for a cue, smaller if it would be higher than the free area. The same for most frames, so it is remembered. */
function blockFor(ctx: Ctx, cue: Cue, look: Look, areaWidth: number, areaHeight: number, unit: number): Block {
  const fonts = [arabicFont(look, look.arabicSize * unit), meaningFont(look, look.meaningSize * unit), secondFont(look, look.secondSize * unit)];
  const texts = [cue.arabic, cue.meaning, cue.second];
  // The widths are in the key because they change when a web font arrives.
  const widths = fonts.map((font, i) => { ctx.font = font; return ctx.measureText(texts[i]).width; });
  const key = [
    ...fonts, ...widths, ...texts, cue.number, cue.reference, areaWidth, areaHeight, look.width,
    look.backing, look.outlineWidth, look.meaningCapitals, look.namePlace, look.wordColoured,
  ].join("\u0000");
  let block = blocks.get(key);
  if (block) return block;

  let size = unit;
  for (let tries = 0; tries < 30; tries++) {
    const pad = look.backing === "panel" ? 2 * PANEL_PAD_Y * size : 0;
    block = buildBlock(ctx, cue, look, usableWidth(look, areaWidth, unit), size);
    if (block.height + pad <= areaHeight) break;
    // Smaller text also needs fewer lines, so the height falls faster than the size.
    size *= clamp(Math.sqrt(areaHeight / (block.height + pad)), 0.3, 0.97);
  }
  if (blocks.size >= 40) blocks.clear();
  blocks.set(key, block!);
  return block!;
}

function freeArea(width: number, height: number, inset: Inset) {
  const left = width * inset.left, top = height * inset.top;
  return { left, top, width: Math.max(1, width * (1 - inset.right) - left), height: Math.max(1, height * (1 - inset.bottom) - top) };
}

function setShadow(ctx: Ctx, strength: number, unit: number) {
  // Shadows ignore the context's transform, unlike all else.
  const { a, b } = ctx.getTransform(), zoom = Math.hypot(a, b);
  ctx.shadowColor = translucent("#000000", strength);
  ctx.shadowBlur = 1.1 * unit * zoom;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0.25 * unit * zoom;
}

export function drawSubtitle(ctx: Ctx, cue: Cue, time: number, look: Look, width: number, height: number, inset: Inset, place: number): void {
  const unit = Math.min(width, height) / 100, area = freeArea(width, height, inset);
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  const block = blockFor(ctx, cue, look, area.width, area.height, unit);
  if (block.lines.length) {
    const panel = look.backing === "panel", padX = panel ? PANEL_PAD_X * unit : 0;
    const padY = panel ? Math.min(PANEL_PAD_Y * unit, Math.max(0, area.height - block.height) / 2) : 0;
    const x = area.left + area.width / 2;
    const top = area.top + padY + Math.max(0, area.height - block.height - 2 * padY) * clamp(place, 0, 100) / 100;

    if (panel) {
      const shape = new Path2D(), w = block.width + 2 * padX, h = block.height + 2 * padY;
      shape.roundRect(x - w / 2, top - padY, w, h, Math.min(look.panelRoundness * unit, w / 2, h / 2));
      ctx.fillStyle = translucent(look.panelColour, look.panelOpacity);
      ctx.fill(shape);
    }

    const outlined = look.backing === "outline" && look.outlineWidth > 0;
    if (look.backing === "outline" && look.shadow > 0) setShadow(ctx, look.shadow, unit);
    if (outlined) {
      // All outlines go first, so that none covers the letters of a line above it.
      ctx.strokeStyle = look.outlineColour;
      ctx.lineWidth = 2 * look.outlineWidth * unit;
      for (const line of block.lines) {
        prepare(ctx, line);
        ctx.strokeText(line.text, x, top + line.y);
      }
      ctx.shadowColor = "transparent";
    }
    const recited = look.wordColoured ? cue.starts.findLastIndex((start) => start <= time) : -1;
    // The number is the last "word" of the verse, but is never recited.
    const wordCount = recited < 0 ? 0 : cue.arabic.trim().split(/\s+/).length;
    for (const line of block.lines) {
      prepare(ctx, line);
      ctx.fillStyle = look[line.colour];
      const index = line.words && recited < wordCount ? recited - line.words.first : -1;
      if (line.words && index >= 0 && index < line.words.edges.length - 1) fillWithWord(ctx, line, line.words.edges, index, x, top + line.y, look.wordColour);
      else ctx.fillText(line.text, x, top + line.y);
    }
  }
  ctx.restore();
}

function prepare(ctx: Ctx, line: Line) {
  ctx.font = line.font;
  ctx.direction = line.colour === "arabicColour" ? "rtl" : "ltr";
}

/** Paints the whole line twice, each time showing only a part: so letters keep their shape and place, and no colour shines through at the edges. */
function fillWithWord(ctx: Ctx, line: Line, edges: number[], index: number, x: number, y: number, colour: string) {
  const right = x + line.width / 2, far = 3 * line.px;
  const from = Math.round(right - edges[index + 1]), to = Math.round(right - edges[index]);
  const word = new Path2D(), rest = new Path2D();
  word.rect(from, y - far, to - from, 2 * far);
  rest.rect(x - line.width / 2 - far, y - far, line.width + 2 * far, 2 * far);
  rest.addPath(word);
  ctx.save();
  ctx.clip(rest, "evenodd");
  ctx.fillText(line.text, x, y);
  ctx.restore();
  ctx.save();
  ctx.clip(word);
  ctx.fillStyle = colour;
  ctx.fillText(line.text, x, y);
  ctx.restore();
}

export function drawCornerName(ctx: Ctx, text: string, look: Look, width: number, height: number, inset: Inset): void {
  if (!text.trim()) return;
  const unit = Math.min(width, height) / 100, area = freeArea(width, height, inset);
  ctx.save();
  ctx.direction = "ltr";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  let px = look.meaningSize * NAME_SIZE * unit;
  ctx.font = meaningFont(look, px);
  const wide = ctx.measureText(text).width;
  if (wide > area.width) ctx.font = meaningFont(look, (px *= area.width / wide));
  const x = area.left + area.width, y = area.top + px;
  // Its own thin edge, whatever the look: at the top there is often no darkening behind it.
  const edge = isLight(look.nameColour) ? "#000000" : "#ffffff";
  setShadow(ctx, 0.6, unit);
  ctx.strokeStyle = translucent(edge, 0.55);
  ctx.lineWidth = 0.3 * unit;
  ctx.strokeText(text, x, y);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = look.nameColour;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 110;
}

const DARK_SHARE = 0.58, DARK_STEPS = 12;

export function drawDarkening(ctx: Ctx, look: Look, place: number, width: number, height: number): void {
  if (look.darkening <= 0) return;
  const size = height * DARK_SHARE, bottom = place >= 50;
  const gradient = bottom ? ctx.createLinearGradient(0, height - size, 0, height) : ctx.createLinearGradient(0, size, 0, 0);
  for (let i = 0; i <= DARK_STEPS; i++) {
    const t = i / DARK_STEPS;
    gradient.addColorStop(t, translucent(look.darkeningColour, look.darkening * t * t * (3 - 2 * t)));
  }
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(0, bottom ? height - size : 0, width, size);
  ctx.restore();
}
