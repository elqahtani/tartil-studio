import type { Cue } from "./cues.ts";
import { autoY, isUpright, SAFE, UPRIGHT } from "./frame.ts";
import { arabicFontOf, type Look } from "./look.ts";

const two = (n: number) => String(n).padStart(2, "0");
function clock(t: number, mark: string, digits: number): string {
  const unit = 10 ** digits, all = Math.max(0, Math.round(t * unit)), s = Math.floor(all / unit);
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}${mark}${String(all % unit).padStart(digits, "0")}`;
}
const linesOf = (c: Cue) => [[c.arabic, c.number].filter(Boolean).join(" "), c.meaning, c.second, c.reference].filter(Boolean);

export const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${clock(c.start, ",", 3)} --> ${clock(c.end, ",", 3)}\n${linesOf(c).join("\n")}\n`).join("\n");
export const toVtt = (cues: Cue[]) => `WEBVTT\n\n${cues.map((c) => `${clock(c.start, ".", 3)} --> ${clock(c.end, ".", 3)}\n${linesOf(c).join("\n").replace(/&/g, "&amp;").replace(/</g, "&lt;")}\n`).join("\n")}`;

const assColor = (hex: string, alpha = 0) => `&H${[alpha, parseInt(hex.slice(5, 7), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(1, 3), 16)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
export function toAss(cues: Cue[], look: Look, width: number, height: number, video: boolean): string {
  const upright = isUpright([width, height]), unit = (Math.min(width, height) / 100) * (upright ? UPRIGHT : 1), side = (v: number, even = 0.07) => (upright ? v : even);
  const y = (look.place ?? autoY(video)) / 100, free = height * (1 - side(SAFE.top) - side(SAFE.bottom)), all = width * (1 - side(SAFE.left) - side(SAFE.right)), spare = (all * (1 - look.width / 100)) / 2;
  // Anchored at the nearer edge, or around a point in between.
  const align = y < 0.34 ? 8 : y > 0.66 ? 2 : 5, margin = align === 8 ? height * side(SAFE.top) + free * y : height * side(SAFE.bottom) + free * (1 - y);
  const point = align === 5 ? `{\\pos(${Math.round(width * side(SAFE.left) + all / 2)},${Math.round(height * side(SAFE.top) + free * y)})}` : "";
  const clean = (s: string) => s.replace(/[{}\\]/g, ""), box = look.backing === "panel", edge = look.backing === "outline", time = (t: number) => clock(t, ".", 2).slice(1);
  const color = (hex: string) => `&H${assColor(hex).slice(4)}&`, big = look.arabicSize * unit, small = look.meaningSize * unit;
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${width}\nPlayResY: ${height}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: Ayat,${arabicFontOf(look).installedAs ?? look.arabicFont},${Math.round(big * 1.35)},${assColor(look.arabicColour)},&H00FFFFFF,${box ? assColor(look.panelColour, Math.round(255 * (1 - look.panelOpacity))) : assColor(look.outlineColour)},&H80000000,0,0,0,0,100,100,0,0,${box ? 3 : 1},${(box ? unit * 1.5 : edge ? unit * look.outlineWidth : 0).toFixed(1)},${(edge && look.shadow ? unit * 0.3 : 0).toFixed(1)},${align},${Math.round(width * side(SAFE.left) + spare)},${Math.round(width * side(SAFE.right) + spare)},${Math.round(margin)},1\n\n` +
    `[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` +
    cues.map((c) => {
      const line = (t: string, size: number, hex: string, more = "") => (t ? `\\N{\\fn${look.meaningFont}\\b${look.meaningBold ? 1 : 0}\\fs${Math.round(size * 1.25)}\\c${color(hex)}${more}}${clean(t)}` : "");
      const corner = look.namePlace === "corner" && c.reference ? `\nDialogue: 0,${time(c.start)},${time(c.end)},Ayat,,0,0,0,,{\\an9\\pos(${Math.round(width * (1 - side(SAFE.right)))},${Math.round(height * side(SAFE.top))})\\fn${look.meaningFont}\\fs${Math.round(small)}\\c${color(look.nameColour)}}${clean(c.reference.replace("QS. ", ""))}` : "";
      return `Dialogue: 0,${time(c.start)},${time(c.end)},Ayat,,0,0,0,,${point}${[c.arabic, c.number].filter(Boolean).map(clean).join("\\h")}${line(look.meaningCapitals ? c.meaning.toUpperCase() : c.meaning, small, look.meaningColour)}${line(c.second, look.secondSize * unit, look.secondColour, "\\i1\\b0")}${look.namePlace === "below" ? line(c.reference, small * 0.82, look.nameColour) : ""}${corner}`;
    }).join("\n") + "\n";
}
