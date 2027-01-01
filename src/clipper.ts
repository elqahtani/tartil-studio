// Divides a recitation into short videos of so many verses each. Cuts fall in the pause between two verses.
import type { Ayah, Cue } from "./cues.ts";
import type { Quran } from "./quran.ts";

export interface ClipPlan { size: number; /** a new surah begins a new video */ bySurah: boolean; /** what is left over at the end joins the video before it */ joinRest: boolean; thumbs: boolean }
export const DEFAULT_PLAN: ClipPlan = { size: 5, bySurah: true, joinRest: false, thumbs: true };
export interface Clip { /** that of its first verse */ id: string; ayahs: Ayah[]; /** how many numbered verses */ count: number; start: number; end: number; surah: string; range: string; /** place in SURAHS, or -1 for several */ index: number }

/** What is never cut apart: a verse that is said again, and the basmalah with the verse after it. */
function unitsOf(q: Quran, ayahs: Ayah[]): Ayah[][] {
  const units: Ayah[][] = [];
  for (const a of ayahs) {
    const before = units.at(-1)?.at(-1);
    if (before && (before.verse === a.verse || (q.verses[before.verse].ayah === 0 && a.verse === before.verse + 1))) units.at(-1)!.push(a); else units.push([a]);
  }
  return units;
}
const numbered = (q: Quran, unit: Ayah[]) => unit.some((a) => q.verses[a.verse].ayah > 0);

/** The ids of the verses that videos begin with. */
export function planStarts(q: Quran, ayahs: Ayah[], { size, bySurah, joinRest }: ClipPlan): string[] {
  const clips: { id: string; count: number; surah: number }[] = [];
  for (const u of unitsOf(q, ayahs)) {
    const now = clips.at(-1), surah = q.verses[u[0].verse].surah, one = +numbered(q, u);
    if (!now || now.count + one > size || (bySurah && now.surah !== surah)) clips.push({ id: u[0].id, count: one, surah }); else { now.count += one; now.surah = surah; }
  }
  return clips.filter((c, i) => {
    const rest = c.count < size && (bySurah ? clips[i + 1]?.surah !== c.surah : i === clips.length - 1);
    return !(joinRest && rest && i > 0 && (!bySurah || clips[i - 1].surah === c.surah));
  }).map((c) => c.id);
}

/** Moves the end of a video by one verse, which the next one loses or gets. */
export function moveEnd(q: Quran, ayahs: Ayah[], starts: string[], clip: string, by: 1 | -1): string[] {
  const firsts = unitsOf(q, ayahs).map((u) => u[0].id), i = starts.indexOf(clip), next = starts[i + 1];
  const to = (next ? firsts.indexOf(next) : firsts.length) + by;
  if (to <= firsts.indexOf(clip) || to > firsts.length) return starts;
  const after = starts[i + 2], out = starts.filter((s) => s !== next);
  // The next video is gone once it has no verse left.
  if (to < firsts.length && firsts[to] !== after) out.splice(i + 1, 0, firsts[to]);
  return out;
}

const BEFORE = 0.4, AFTER = 0.8;
export function clipsOf(q: Quran, ayahs: Ayah[], starts: string[], length: number, names: string[]): Clip[] {
  const at = ayahs.flatMap((a, i) => (i === 0 || starts.includes(a.id) ? [i] : []));
  return at.map((from, k) => {
    const to = at[k + 1] ?? ayahs.length, list = ayahs.slice(from, to), first = list[0], last = list.at(-1)!, ends = Math.max(...list.map((a) => a.end));
    const verses = list.map((a) => q.verses[a.verse]).filter((v) => v.ayah > 0), one = verses.every((v) => v.surah === verses[0].surah), a = verses[0], b = verses.at(-1);
    const low = Math.min(...verses.map((v) => v.ayah)), high = Math.max(...verses.map((v) => v.ayah)), lead = q.verses[first.verse];
    return {
      id: first.id, ayahs: list, count: unitsOf(q, list).filter((u) => numbered(q, u)).length,
      start: Math.max(0, Math.min(first.start, Math.max(ayahs[from - 1]?.end ?? 0, first.start - BEFORE))),
      end: Math.min(length || Infinity, Math.max(ends, Math.min(ayahs[to]?.start ?? Infinity, last.end + AFTER))),
      surah: !a ? names[lead.surah - 1] : one ? names[a.surah - 1] : `${names[a.surah - 1]} – ${names[b!.surah - 1]}`,
      range: !a ? "Basmalah" : one ? (low === high ? `${low}` : `${low}–${high}`) : `${a.ayah} – ${b!.ayah}`,
      index: one ? (a ?? lead).surah - 1 : -1,
    };
  });
}
/** Only its own: in the pause before it, the corner would otherwise still name the verse before. */
export const cuesIn = (cues: Cue[], c: Clip) => { const last = Math.max(...c.ayahs.map((a) => a.end)); return cues.filter((x) => x.start >= c.ayahs[0].start - 1e-6 && x.start < last); };
export const fileNameOf = (...parts: string[]) => parts.map((p) => p.replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")).filter(Boolean).join("-");
