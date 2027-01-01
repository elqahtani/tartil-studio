// Turns verses into subtitles: one each, or several where a verse is too long to be read at once.
import type { Madinah, Quran } from "./quran.ts";

export interface Ayah { id: string; verse: number; start: number; end: number; confidence: number; fromWord: number; toWord: number; times: ([number, number] | null)[] }
export interface Cue { start: number; end: number; arabic: string; meaning: string; /** the English one */ second: string; reference: string; number: string; /** when each Arabic word begins */ starts: number[] }
/** How much is shown at once: what fits on one line of Arabic and two of meaning, whole verses, or pieces of at most so many words or letters that stay for at least `minSeconds`. */
export interface Length { by: "baris" | "ayat" | "kata" | "huruf"; words: number; letters: number; minSeconds: number }
/** Widths as shares of the line, for a given look and shape. */
export interface Ruler { arabic: (text: string) => number; meaning: (text: string) => number; second: (text: string) => number }
export const DEFAULT_LENGTH: Length = { by: "kata", words: 12, letters: 50, minSeconds: 1 };
export interface CueOptions { length: Length; ruler?: Ruler; /** write in the spelling of the Madinah mushaf */ madinah?: Madinah; english?: Map<string, string>; mark?: "brackets" | "circle"; meaning: boolean; reference: boolean; number: boolean; surahNames: string[] }

const arabicDigits = (n: number) => [...String(n)].map((d) => String.fromCharCode(0x660 + +d)).join("");
export const ayahMark = (n: number, mark: CueOptions["mark"] = "brackets") => (mark === "circle" ? `\u06DD${arabicDigits(n)}` : `﴿${arabicDigits(n)}﴾`);

/** Start of every word, evenly spread where it was not heard. */
function wordStarts(a: Ayah): number[] {
  const n = a.toWord - a.fromWord, out: number[] = [];
  const known: [number, number][] = [[0, a.start]];
  for (let k = 1; k < n; k++) { const t = a.times[a.fromWord + k]; if (t && t[0] > known.at(-1)![1] && t[0] < a.end) known.push([k, t[0]]); }
  known.push([n, a.end]);
  for (let i = 0; i + 1 < known.length; i++) { const [k0, t0] = known[i], [k1, t1] = known[i + 1]; for (let k = k0; k < k1; k++) out.push(t0 + ((t1 - t0) * (k - k0)) / (k1 - k0)); }
  return out;
}

/** Places to divide `n` words into `parts`, near equal shares but where `bonus` says it is natural. */
function divide(n: number, shares: number[], reach: number, bonus: (k: number) => number): number[] {
  const cuts: number[] = [];
  shares.forEach((share, p) => {
    const ideal = share * n, low = (cuts.at(-1) ?? 0) + 1, high = n - (shares.length - p);
    let best = Math.max(low, Math.min(high, Math.round(ideal))), top = -Infinity;
    for (let k = Math.max(low, Math.ceil(ideal - reach)); k <= Math.min(high, ideal + reach); k++) { const v = bonus(k) - Math.abs(k - ideal) / reach; if (v > top) { top = v; best = k; } }
    cuts.push(best);
  });
  return cuts;
}

/** Divides words into the fewest pieces that keep to the limit, as even as can be, preferably where the reciter paused. */
export function pieces(sizes: number[], max: number, most: number, pause: (k: number) => number, least = 1): number[] {
  const n = sizes.length, sum = [0]; for (const s of sizes) sum.push(sum.at(-1)! + s);
  let count = 0, room = 0; for (const s of sizes) { if (!count || room + s > max) { count++; room = 0; } room += s; }
  count = Math.max(count, Math.min(n, least));
  if (count > most) { count = Math.max(1, most); max = Infinity; }
  const share = sum[n] / count; let best = Array<number>(n + 1).fill(Infinity); best[0] = 0;
  const from: Int16Array[] = [];
  for (let p = 1; p <= count; p++) {
    const next = Array<number>(n + 1).fill(Infinity), back = new Int16Array(n + 1);
    for (let j = p; j <= n; j++) for (let i = j - 1; i >= p - 1; i--) {
      const size = sum[j] - sum[i]; if (size > max && j - i > 1) break;
      const cost = best[i] + ((size - share) / share) ** 2 - (i ? pause(i) * 0.25 : 0);
      if (cost < next[j]) { next[j] = cost; back[j] = i; }
    }
    from.push(back); best = next;
  }
  const cuts: number[] = []; for (let p = count - 1, j = n; p > 0; p--) cuts.unshift((j = from[p][j]));
  return cuts;
}

export function cuesOf(q: Quran, meanings: Map<string, string>, ayahs: Ayah[], o: CueOptions): Cue[] {
  const cues: Cue[] = [];
  for (const a of ayahs) {
    const v = q.verses[a.verse], key = v.ayah === 0 ? "1:1" : `${v.surah}:${v.ayah}`, whole = a.fromWord === 0 && a.toWord === v.count;
    // What is written need not be divided like what was listened for.
    const units = o.madinah?.get(key)?.filter((u) => u.at >= a.fromWord && u.at < a.toWord) ?? q.words.slice(v.first + a.fromWord, v.first + a.toWord).map((text, k) => ({ text, at: a.fromWord + k }));
    const words = units.map((u) => u.text), n = words.length; if (!n) continue;
    const heard = wordStarts(a), starts = units.map((u) => heard[u.at - a.fromWord]), { by, minSeconds } = o.length;
    const pause = (k: number) => { const before = a.times[units[k].at - 1], after = a.times[units[k].at]; return before && after ? Math.min(2, Math.max(0, after[0] - before[1])) : 0; };
    const last = o.number && v.ayah > 0 && a.toWord === v.count ? ayahMark(v.ayah, o.mark) : "";
    const line = by === "baris" ? o.ruler : undefined, sizes = words.map((w, k) => (line ? line.arabic(`${w} ${k === n - 1 ? last : ""}`) : by === "kata" ? 1 : w.replace(/[\p{M}ـ]/gu, "").length));
    const letters = (to: number) => words.slice(0, to).join("").length / words.join("").length;
    const most = Math.floor((a.end - a.start) / minSeconds), limit = line ? 1 : by === "kata" ? o.length.words : o.length.letters;
    const texts = [o.meaning ? meanings : undefined, o.english].map((m) => (whole && m?.get(key)) || "").map((t) => t.split(/\s+/).filter(Boolean));
    // A meaning too short to divide stays on screen for the whole verse.
    const share = (tokens: string[], cuts: number[]) => {
      if (tokens.length < (cuts.length + 1) * 2) return [...cuts, n].map(() => tokens.join(" "));
      const at = [0, ...divide(tokens.length, cuts.map(letters), 4, (k) => (/[.;:!?]["”)\]]*$/.test(tokens[k - 1]) ? 1.2 : /[,\-–]["”)\]]*$/.test(tokens[k - 1]) ? 0.9 : 0)), tokens.length];
      return at.slice(1).map((to, i) => tokens.slice(at[i], to).join(" "));
    };
    const wide = [line?.meaning, line?.second];
    let cuts: number[] = [], shown: string[][] = [];
    // Arabic and meaning run at different speeds: add a piece until no meaning needs a third line.
    for (let least = line ? Math.ceil(Math.max(...texts.map((t, i) => wide[i]!(t.join(" ")))) / 2) : 1, tries = 0; tries < 12; least = cuts.length + 2, tries++) {
      const before = cuts.length;
      cuts = by === "ayat" ? [] : pieces(sizes, limit, most, pause, least);
      shown = texts.map((t) => share(t, cuts));
      if (!line || (tries && cuts.length === before) || shown.every((list, i) => list.every((t) => wide[i]!(t) <= 1.9))) break;
    }
    const at = [0, ...cuts, n], parts = cuts.length + 1;
    for (let p = 0; p < parts; p++) cues.push({
      start: p ? starts[at[p]] : a.start, end: p === parts - 1 ? a.end : starts[at[p + 1]],
      arabic: words.slice(at[p], at[p + 1]).join(" "), meaning: shown[0][p], second: shown[1][p],
      starts: starts.slice(at[p], at[p + 1]),
      reference: o.reference && v.ayah > 0 ? `QS. ${o.surahNames[v.surah - 1]}: ${v.ayah}` : "",
      number: p === parts - 1 ? last : "",
    });
  }
  return cues.sort((x, y) => x.start - y.start);
}
