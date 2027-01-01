import { DEFAULT_PLAN, type ClipPlan } from "./clipper.ts";
import { DEFAULT_LENGTH, type Length } from "./cues.ts";
import { DEFAULT_FRAMING, type Framing } from "./frame.ts";
import { DEFAULT_LOOK, type Look } from "./look.ts";
import { DEFAULT_THUMB, type ThumbLook } from "./thumbnail.ts";
export interface Settings { look: Look; framing: Framing; length: Length; meaning: boolean; english: boolean; reference: boolean; number: boolean; safe: boolean; plan: ClipPlan; thumb: ThumbLook }
export const DEFAULTS: Settings = { look: DEFAULT_LOOK, framing: DEFAULT_FRAMING, length: DEFAULT_LENGTH, meaning: true, english: false, reference: true, number: true, safe: true, plan: DEFAULT_PLAN, thumb: DEFAULT_THUMB };
export const clock = (t: number) => { const d = Math.round(t * 10); return `${Math.floor(d / 600)}:${((d % 600) / 10).toFixed(1).padStart(4, "0")}`; };
export const parseClock = (s: string) => { const p = s.trim().replace(",", ".").split(":").map(Number); return p.length && p.every((n) => Number.isFinite(n) && n >= 0) ? p.reduce((a, n) => a * 60 + n, 0) : null; };
let nextId = 0;
export const newId = () => `${Date.now().toString(36)}-${nextId++}`;
export function download(data: Blob | string, name: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(typeof data === "string" ? new Blob([data], { type: "text/plain;charset=utf-8" }) : data);
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
