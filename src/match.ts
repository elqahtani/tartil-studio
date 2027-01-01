// The likeliest path (Viterbi, beam search) of the heard words through the whole text. All scores are
// log-likelihood ratios in nats against "this word is ordinary speech", which scores 0.
import type { HeardWord } from "./asr-engine.ts";
import { comparable, type Quran } from "./quran.ts";

export interface Segment { verse: number; start: number; end: number; confidence: number; fromWord: number; toWord: number; times: ([number, number] | null)[] }

const COST = {
  missedWord: 2.3, addedWord: 2.5, wrongWord: 3.2, // within a verse
  missedBasmalah: 1, // in all, between two surahs
  join: 1.2, // words run together or split
  // going somewhere else; `inside` is the most that starting inside a verse adds
  anywhere: 10, inside: 4, sameSurah: 7, nextVerse: 3, sameVerse: 4, formula: 7.5, // at most
  leave: 3, // stopping inside a verse
  cutOff: 0.5, // the recording ends inside a verse
};
const MAX_WORD = 8.5, MAX_MISSED = 7, BEAM = 13, LETTER = 2.6, EVIDENCE = 11, EVIDENCE_LOOSE_END = 5, EVIDENCE_PIECE = 11, EVIDENCE_COMMON = 6;

const BASMALAH = "بسم الله الرحمن الرحيم";
// Said around a recitation, and no verses. They take part like verses, and are then left out.
const FORMULAS = [
  "اعوذ بالله من الشيطان الرجيم", "اعوذ بالله السميع العليم من الشيطان الرجيم من همزه ونفخه ونفثه", BASMALAH,
  "الله اكبر", "الله اكبر كبيرا والحمد لله كثيرا وسبحان الله بكره واصيلا", "لا اله الا الله", "اشهد ان لا اله الا الله وحده لا شريك له واشهد ان محمدا عبده ورسوله",
  "امين", "صدق الله العظيم", "السلام عليكم ورحمه الله وبركاته", "وعليكم السلام ورحمه الله وبركاته", "سمع الله لمن حمده", "ربنا ولك الحمد",
  "سبحان الله وبحمده", "سبحان ربي العظيم", "سبحان ربي الاعلي", "سبحان الله والحمد لله", "ولا اله الا الله والله اكبر", "ولا حول ولا قوه الا بالله العلي العظيم", "استغفر الله العظيم",
  "الحمد لله رب العالمين والصلاه والسلام علي اشرف الانبياء والمرسلين", "الحمد لله والصلاه والسلام علي رسول الله وعلي اله وصحبه اجمعين", "صلي الله عليه وسلم", "سبحانه وتعالي", "قال الله تعالي", "يقول الله عز وجل", "ان شاء الله", "وان محمدا رسول الله", "السلام عليك ايها النبي ورحمه الله وبركاته", "ما شاء الله",
  "ان الحمد لله نحمده ونستعينه ونستغفره ونعوذ بالله من شرور انفسنا ومن سييات اعمالنا", "السلام علينا وعلي عباد الله الصالحين", "اللهم صل علي محمد وعلي ال محمد", "رضي الله عنه",
];

const LETTER_NAMES: Record<string, string> = {
  ا: "الف", ل: "لام", م: "ميم", ص: "صاد", ر: "را", ك: "كاف", ه: "ها", ي: "يا", ع: "عين", ط: "طا", س: "سين", ح: "حا", ق: "قاف", ن: "نون",
};
const OPENINGS = new Set(["الم", "المص", "الر", "المر", "كهيعص", "طه", "طسم", "طس", "يس", "ص", "حم", "عسق", "ق", "ن"]);

// --- how alike two words are ---

const code = (letter: string) => letter.charCodeAt(0) - 0x620;
const SWAP = new Float32Array(64 * 64).fill(3.2), DROP = new Float32Array(64).fill(2.8);
for (const group of ["اعهح", "تطد", "سصثز", "ذزظضد", "قكغخ", "خحه", "غع", "نم", "وي", "اي", "ته", "بفم", "جش"]) {
  for (const a of group) for (const b of group) SWAP[code(a) * 64 + code(b)] = 1.6;
}
for (let c = 0; c < 64; c++) SWAP[c * 65] = 0;
for (const c of "اويه") DROP[code(c)] = 1.4;

interface Word { text: string; letters: Uint8Array; has: [number, number] }
const makeWord = (text: string): Word => {
  const letters = Uint8Array.from(text, code), has: [number, number] = [0, 0];
  for (const c of letters) has[c >> 5] |= 1 << (c & 31);
  return { text, letters, has };
};
const bits = (n: number) => {
  n -= (n >>> 1) & 0x55555555;
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
};
const row = new Float32Array(256);

/** Weighted edit distance, or Infinity when it is above `limit`. */
function distance(a: Word, b: Word, limit: number): number {
  if (a.text === b.text) return 0;
  const n = a.letters.length, m = Math.min(b.letters.length, row.length - 1);
  if (Math.abs(n - m) * 1.4 > limit) return Infinity;
  row[0] = 0;
  for (let j = 0; j < m; j++) row[j + 1] = row[j] + DROP[b.letters[j]];
  for (let i = 0; i < n; i++) {
    const c = a.letters[i], drop = DROP[c];
    let diagonal = row[0], least = row[0] += drop;
    for (let j = 0; j < m; j++) {
      const d = b.letters[j];
      const v = Math.min(diagonal + SWAP[c * 64 + d], row[j + 1] + drop, row[j] + DROP[d]);
      diagonal = row[j + 1];
      row[j + 1] = v;
      if (v < least) least = v;
    }
    if (least > limit) return Infinity;
  }
  return row[m] <= limit ? row[m] : Infinity;
}

// --- the text, prepared for searching ---

interface Likeness { entries: Uint16Array; scores: Float32Array }
interface Index {
  size: number; // tokens: the words of the text, opening letters one by one, and then the formulas
  verse: Int32Array; // of each token; -1 for formulas
  word: Int32Array; // its place in the verse
  home: Uint8Array; // its surah; 0 for formulas
  missed: Float32Array; // running total of what it costs to miss the tokens before this one
  enter: Float32Array; // cost of starting here out of nowhere
  inside: Float32Array; // extra cost of starting here rather than at the first word of the verse
  leave: Float32Array;
  id: Uint16Array; // entry of each token
  entries: { word: Word; span: number; at: number[] }[]; // different words, with the tokens where they begin
  has: Int32Array; // Word.has of each entry, side by side
  surprise: Map<string, number>; // of hearing this word in any speech
  alike: Map<string, Likeness>; // found before
  joined: Map<string, Word>;
  room: { // used again by every search
    fronts: [Front, Front, Front];
    cameFrom: Int32Array; gained: Float32Array; kinds: Uint8Array; // what the matches of this unit came from, until it is known which are worth keeping
  };
}
const formulaCost = (words: number) => Math.min(COST.formula, 2 + 2 * words);
const indexes = new WeakMap<Quran, Index>();

function buildIndex(q: Quran): Index {
  const verse: number[] = [], word: number[] = [], home: number[] = [], ids: number[] = [], starts: number[] = [], free: boolean[] = [];
  const entries: Index["entries"] = [], known = new Map<string, number>(), spelled = new Map<string, string>();
  const entryOf = (text: string, span: number) => {
    const key = span + text;
    let id = known.get(key);
    if (id === undefined) { known.set(key, id = entries.length); entries.push({ word: makeWord(text), span, at: [] }); }
    return id;
  };
  const counts = new Map<string, number>();
  const add = (text: string, v: number, w: number, surah: number, start: number, basmalah = false) => {
    const id = entryOf(text, 1);
    entries[id].at.push(ids.length);
    ids.push(id); verse.push(v); word.push(w); home.push(surah); starts.push(start); free.push(basmalah);
  };
  q.verses.forEach((v, n) => {
    const start = ids.length;
    for (let w = 0; w < v.count; w++) {
      const raw = q.words[v.first + w];
      let text = spelled.get(raw);
      if (text === undefined) spelled.set(raw, text = comparable(raw));
      counts.set(text, (counts.get(text) ?? 0) + 1);
      if (w > 0 || v.ayah < 1 || v.ayah > 2 || !OPENINGS.has(text) || (text === "الم" && v.count > 1 && v.surah !== 2 && v.surah !== 3)) {
        add(text, n, w, v.surah, start, v.ayah === 0);
        continue;
      }
      const names = [...text].map((c) => LETTER_NAMES[c]), first = ids.length;
      for (const name of names) add(name, n, w, v.surah, start);
      if (names.length > 1) entries[entryOf(text, names.length)].at.push(first); // written as in the text
      for (let a = 0; a < names.length; a++) for (let b = a + 2; b <= names.length; b++) entries[entryOf(names.slice(a, b).join(""), b - a)].at.push(first + a);
    }
  });
  for (const f of FORMULAS) {
    const start = ids.length;
    f.split(" ").forEach((w, i) => add(comparable(w), -1, i, 0, start));
  }

  const size = ids.length, missed = new Float32Array(size + 1), enter = new Float32Array(size), inside = new Float32Array(size), leave = new Float32Array(size);
  for (let t = 0; t < size; t++) {
    const first = starts[t] === t, last = starts[t + 1] !== starts[t];
    missed[t + 1] = missed[t] + (verse[t] < 0 ? 100 : free[t] ? COST.missedBasmalah / 4 : COST.missedWord);
    inside[t] = first ? 0 : Math.min(COST.inside, COST.missedWord * (t - starts[t]));
    enter[t] = (verse[t] < 0 ? formulaCost(starts.lastIndexOf(starts[t]) - starts[t] + 1) : COST.anywhere) + inside[t];
    leave[t] = last ? 0 : COST.leave;
  }
  const total = q.words.length, surprise = new Map<string, number>();
  for (const [text, n] of counts) surprise.set(text, Math.min(MAX_WORD, -Math.log(n / total)));
  return {
    size, has: Int32Array.from(entries.flatMap((e) => e.word.has)), missed, enter, inside, leave, surprise, entries, verse: Int32Array.from(verse), word: Int32Array.from(word), home: Uint8Array.from(home),
    id: Uint16Array.from(ids), alike: new Map(), joined: new Map(),
    room: { fronts: [new Front(size), new Front(size), new Front(size)], cameFrom: new Int32Array(size), gained: new Float32Array(size), kinds: new Uint8Array(size) },
  };
}

const surpriseOf = (ix: Index, text: string) => ix.surprise.get(text) ?? Math.min(MAX_WORD, LETTER * text.length);

/** All entries that `heard` may well be, with how much it speaks for them. */
function alike(ix: Index, heard: Word): Likeness {
  const old = ix.alike.get(heard.text);
  if (old) return old;
  const entries: number[] = [], scores: number[] = [], { has } = ix, [low, high] = heard.has;
  const surprise = surpriseOf(ix, heard.text), limit = surprise - 0.5, n = ix.entries.length;
  const unlike = Math.floor(limit / 1.4); // so many letters may be in one word only
  for (let e = 0; e < n; e++) {
    const l = has[e * 2], h = has[e * 2 + 1];
    if (bits(low & ~l) + bits(high & ~h) > unlike || bits(l & ~low) + bits(h & ~high) > unlike) continue;
    const d = distance(heard, ix.entries[e].word, limit);
    if (d !== Infinity) { entries.push(e); scores.push(surprise - d); }
  }
  const found = { entries: Uint16Array.from(entries), scores: Float32Array.from(scores) };
  if (ix.alike.size > 10000) ix.alike.clear();
  ix.alike.set(heard.text, found);
  return found;
}

// --- the search ---

interface Unit { word: Word; start: number; end: number }
function unitsOf(heard: HeardWord[]): Unit[] {
  const units: Unit[] = [];
  for (const h of heard) {
    const parts = h.text.split(/\s+/).map(comparable).filter(Boolean), step = (h.end - h.start) / parts.length;
    parts.forEach((p, i) => units.push({ word: makeWord(p), start: h.start + i * step, end: h.start + (i + 1) * step }));
  }
  return units;
}

/** Heard words `unit - heardSpan + 1 .. unit` are the tokens `token - span + 1 .. token`. */
interface Match { unit: number; token: number; span: number; heardSpan: number; score: number; fresh: boolean /* reached by a jump */ }

/** Matches, each pointing to the one before it. */
class Trail {
  size = 0;
  private room = 1 << 14;
  parent = new Int32Array(this.room); unit = new Int32Array(this.room); token = new Int32Array(this.room); score = new Float32Array(this.room);
  kind = new Uint8Array(this.room); // span * 4 + split * 2 + fresh
  add(parent: number, unit: number, token: number, score: number, kind: number): number {
    if (this.size === this.room) {
      this.room *= 2;
      const grow = <T extends Int32Array | Float32Array | Uint8Array>(old: T, bigger: T) => { bigger.set(old); return bigger; };
      this.parent = grow(this.parent, new Int32Array(this.room)); this.unit = grow(this.unit, new Int32Array(this.room)); this.token = grow(this.token, new Int32Array(this.room));
      this.score = grow(this.score, new Float32Array(this.room)); this.kind = grow(this.kind, new Uint8Array(this.room));
    }
    const n = this.size++;
    this.parent[n] = parent; this.unit[n] = unit; this.token[n] = token; this.score[n] = score; this.kind[n] = kind;
    return n;
  }
  back(node: number): Match[] {
    const path: Match[] = [];
    for (; node >= 0; node = this.parent[node]) {
      const kind = this.kind[node];
      path.push({ unit: this.unit[node], token: this.token[node], span: kind >> 2, heardSpan: kind & 2 ? 2 : 1, score: this.score[node], fresh: (kind & 1) > 0 });
    }
    return path.reverse();
  }
}

/** For each token where a path may be: its value and last match. Only the listed tokens count. */
class Front {
  value: Float32Array; node: Int32Array; list: number[] = [];
  constructor(size: number) { this.value = new Float32Array(size).fill(-Infinity); this.node = new Int32Array(size); }
  clear() { for (const t of this.list) this.value[t] = -Infinity; this.list.length = 0; }
  offer(token: number, value: number, node: number): boolean {
    if (value <= this.value[token]) return false;
    if (this.value[token] === -Infinity) this.list.push(token);
    this.value[token] = value; this.node[token] = node;
    return true;
  }
}

function search(ix: Index, units: Unit[], from: number, to: number): Match[] {
  const { missed, enter, inside, leave, verse, home, id } = ix;
  const trail = new Trail(), { cameFrom, gained, kinds } = ix.room;
  let [now, before, earlier] = ix.room.fronts;
  now.clear(); before.clear(); earlier.clear();
  // Not in any verse now: the best path that was last in each surah, its last match, and the last token in a verse. Surah 0 is none yet.
  const outValue = new Float32Array(115).fill(-Infinity), outNode = new Int32Array(115).fill(-1), outToken = new Int32Array(115).fill(-1);
  outValue[0] = 0;
  let out = 0, best = 0; // best surah in outValue; best value anywhere

  const match = (i: number, token: number, value: number, parent: number, score: number, kind: number) => {
    if (value < best - BEAM || !now.offer(token, value, -1)) return;
    cameFrom[token] = parent; gained[token] = score; kinds[token] = kind;
  };

  for (let i = 0; i < units.length; i++) {
    const { word } = units[i], old = before.value;
    now.clear();

    const { entries, scores } = alike(ix, word);
    for (let k = 0; k < entries.length; k++) {
      const { at, span } = ix.entries[entries[k]], score = scores[k];
      for (const t of at) {
        const formula = verse[t] < 0;
        if (!formula && (t < from || t >= to)) continue;
        let value = -Infinity, parent = -1, fresh = 0;
        for (let p = t - 1, last = Math.max(0, t - 1 - MAX_MISSED); p >= last; p--) {
          const v = old[p] - (missed[t] - missed[p + 1]);
          if (v > value) { value = v; parent = before.node[p]; }
        }
        const jump = (v: number, surah: number) => { if (v > value) { value = v; parent = outNode[surah]; fresh = 1; } };
        jump(outValue[out] - enter[t], out);
        const s = home[t];
        let q = outToken[s];
        if (s && q >= 0) {
          const step = verse[t] - verse[q];
          jump(outValue[s] - (step === 0 ? COST.sameVerse + inside[t] / 2 - leave[q] : (step === 1 ? COST.nextVerse : COST.sameSurah) + inside[t]), s);
        }
        if (s > 1 && (q = outToken[s - 1]) >= 0 && leave[q] === 0 && home[q + 1] === s && verse[t] - verse[q] <= 2) { // on to the next surah, with or without basmalah
          jump(outValue[s - 1] - COST.nextVerse - (ix.word[t] === 0 ? 0 : COST.missedWord * ix.word[t]), s - 1);
        }
        match(i, t + span - 1, value + score, parent, score, span * 4 + fresh);
      }
    }

    // One heard word for two of the text, and two for one.
    const two = i > 0 ? joinedWord(ix, units[i - 1].word, word) : undefined;
    if (word.letters.length > 3) for (const p of before.list) {
      if (old[p] < best - BEAM / 2 || p + 2 >= ix.size || verse[p + 2] < 0) continue;
      if (p + 2 >= to) continue;
      const a = ix.entries[id[p + 1]].word, b = ix.entries[id[p + 2]].word;
      if (Math.abs(a.letters.length + b.letters.length - word.letters.length) > 2) continue;
      const surprise = surpriseOf(ix, word.text), d = distance(word, joinedWord(ix, a, b), surprise - 1);
      if (d !== Infinity) match(i, p + 2, old[p] + surprise - d - COST.join, before.node[p], surprise - d, 2 * 4);
    }
    if (two) for (const p of earlier.list) {
      const v = earlier.value[p];
      if (v < best - BEAM / 2 || p + 1 >= ix.size || verse[p + 1] < 0 || p + 1 >= to) continue;
      const a = ix.entries[id[p + 1]].word;
      if (Math.abs(a.letters.length - two.letters.length) > 2) continue;
      const surprise = surpriseOf(ix, two.text), d = distance(two, a, surprise - 1);
      if (d !== Infinity) match(i, p + 1, v + surprise - d - COST.join, earlier.node[p], surprise - d, 4 + 2);
    }

    best = outValue[out];
    for (const t of now.list) if (now.value[t] > best) best = now.value[t];
    const matched = now.list.length, floor = best - BEAM;
    for (let k = 0; k < matched; k++) {
      const t = now.list[k], v = now.value[t];
      if (v < floor) continue;
      const node = now.node[t] = trail.add(cameFrom[t], i, t, gained[t], kinds[t]);
      // A formula leaves one where one was in the text.
      let s = home[t], last = t;
      if (!s) {
        let real = node;
        while (real >= 0 && verse[trail.token[real]] < 0) real = trail.parent[real];
        if (real >= 0) { last = trail.token[real]; s = home[last]; } else last = -1;
      }
      const left = v - leave[t];
      if (left > outValue[s]) { outValue[s] = left; outNode[s] = node; outToken[s] = last; }
    }
    for (const p of before.list) {
      const v = old[p];
      if (v - COST.addedWord >= floor) now.offer(p, v - COST.addedWord, before.node[p]);
      if (v - COST.wrongWord >= floor && p + 1 < ix.size && verse[p + 1] === verse[p] + (ix.word[p + 1] === 0 ? 1 : 0) && p + 1 !== to) now.offer(p + 1, v - COST.wrongWord, before.node[p]);
    }
    for (let s = 0; s < 115; s++) if (outValue[s] > outValue[out]) out = s;
    [earlier, before, now] = [before, now, earlier];
  }

  let value = outValue[out], end = outNode[out];
  for (const t of before.list) {
    const v = before.value[t] - (verse[t] < 0 ? leave[t] : leave[t] ? COST.cutOff : 0);
    if (v > value) { value = v; end = before.node[t]; }
  }
  return trail.back(end);
}

function joinedWord(ix: Index, a: Word, b: Word): Word {
  const text = a.text + b.text;
  let w = ix.joined.get(text);
  if (!w) {
    if (ix.joined.size > 50000) ix.joined.clear();
    ix.joined.set(text, w = makeWord(text));
  }
  return w;
}

// --- what to believe of the path ---

/** How many times the tokens `from`..`to` stand in the text in this order. */
function places(ix: Index, from: number, to: number): number {
  return ix.entries[ix.id[from]].at.filter((t) => {
    for (let k = 1; k <= to - from; k++) if (ix.id[t + k] !== ix.id[from + k]) return false;
    return true;
  }).length;
}

/** In long speech some verse always fits a few words by chance. Keeps the stretches that explain enough of what was heard. */
function convincing(q: Quran, ix: Index, units: Unit[], path: Match[]): Match[] {
  const runs: Match[][] = [];
  for (const m of path) if (m.fresh || !runs.length) runs.push([m]); else runs.at(-1)!.push(m);

  const believed = (run: Match[], beside: boolean) => {
    const first = run[0], last = run.at(-1)!, from = first.token - first.span + 1, begin = first.unit - first.heardSpan + 1;
    if (ix.verse[from] < 0) return false;
    let gain = 0, all = 0;
    run.forEach((m, i) => {
      gain += m.score;
      if (!i) return;
      const missed = m.token - m.span - run[i - 1].token, added = m.unit - m.heardSpan - run[i - 1].unit, wrong = Math.min(missed, added);
      gain -= wrong * COST.wrongWord + (missed - wrong) * COST.missedWord + (added - wrong) * COST.addedWord;
    });
    for (let u = begin; u <= last.unit; u++) all += surpriseOf(ix, units[u].word.text);
    const explained = Math.min(1, gain / all), evidence = explained > 0.5 ? gain * explained : 0;
    let need = EVIDENCE;
    if (ix.inside[from] && begin > 1) need += EVIDENCE_LOOSE_END;
    if (ix.leave[last.token] && last.unit < units.length - 2) need += EVIDENCE_LOOSE_END;
    // A piece of one verse, with nothing of its neighbours: speech is full of such phrases, and many stand in several verses.
    if (!beside && !mostlySaid(run)) need += EVIDENCE_PIECE + EVIDENCE_COMMON * Math.log(places(ix, from, last.token));
    return evidence >= need;
  };
  const wordsSaid = (matches: Match[]) => {
    const said = new Map<number, Set<number>>();
    for (const m of matches) for (let t = m.token - m.span + 1; t <= m.token; t++) {
      const v = ix.verse[t];
      said.set(v, (said.get(v) ?? new Set()).add(ix.word[t]));
    }
    return said;
  };
  const mostlySaid = (matches: Match[]) => [...wordsSaid(matches)].some(([v, words]) => words.size >= 0.7 * q.verses[v].count);

  // Runs that go on where the last one stopped, or go back a little, stand or fall together.
  const kept: Match[] = [];
  let group: Match[][] = [], place = -9;
  const close = () => {
    const matches = group.flat(), beside = [...wordsSaid(matches)].filter(([v, words]) => words.size > 1 || q.verses[v].count === 1).length > 1;
    if (group.some((run) => believed(run, beside))) kept.push(...matches);
    group = [];
  };
  for (const run of runs) {
    const verse = ix.verse[run[0].token];
    if (verse < 0) { kept.push(...run); continue; }
    if (verse < place - 1 || verse > place + 2) close();
    group.push(run);
    place = ix.verse[run.at(-1)!.token];
  }
  close();
  return kept.sort((a, b) => a.unit - b.unit);
}

// --- from the path to segments ---

interface Part { verse: number; matches: Match[] }

function verseParts(q: Quran, ix: Index, path: Match[]): Part[] {
  const parts: Part[] = [];
  let last: Match | undefined;
  for (const m of path) {
    const verse = ix.verse[m.token], part = parts.at(-1);
    let same = part?.verse === verse;
    if (same && verse >= 0 && last && m.token - m.span < last.token) {
      // Going back. It is a second time if the verse was as good as finished and is begun anew.
      const count = q.verses[verse].count, slack = count > 3 ? Math.max(1, Math.floor(count / 5)) : 0;
      const left = count - 1 - ix.word[last.token], offset = ix.word[m.token - m.span + 1], strange = m.unit - m.heardSpan - last.unit;
      same = left > Math.max(slack, count * 0.3) || offset - Math.min(strange, 1) > slack;
    }
    if (same) part!.matches.push(m);
    else if (last && !m.fresh && m.span > 1 && ix.verse[m.token - m.span + 1] !== verse) { // one heard word over the end of a verse
      const first = m.token - m.span + 1;
      if (part?.verse === ix.verse[first]) part.matches.push({ ...m, token: first, span: 1 });
      parts.push({ verse, matches: [{ ...m, span: m.token - first }] });
    } else parts.push({ verse, matches: [m] });
    last = m;
  }
  return parts;
}

function toSegment(q: Quran, ix: Index, units: Unit[], part: Part, before: number, after: number, fromPrevious: boolean, intoNext: boolean): Segment {
  const { count } = q.verses[part.verse], times: Segment["times"] = Array(count).fill(null), quality = new Float32Array(count);
  let lastToken = -1, previous: Match | undefined;
  const put = (token: number, start: number, end: number, good: number) => {
    const word = ix.word[token], more = token > lastToken && lastToken >= 0 && ix.word[lastToken] === word; // the next of a word's letters
    times[word] = [more ? times[word]![0] : start, end];
    quality[word] = good;
    lastToken = token;
  };
  for (const m of part.matches) {
    const first = m.token - m.span + 1, start = units[m.unit - m.heardSpan + 1].start, end = units[m.unit].end;
    if (previous) {
      // Words that were said, but heard as something else.
      const gap = first - previous.token - 1, strange = m.unit - m.heardSpan - previous.unit;
      if (gap > 0 && gap === strange) for (let k = 1; k <= gap; k++) put(previous.token + k, units[previous.unit + k].start, units[previous.unit + k].end, 0.2);
      // Gone back: what follows in the verse is yet to be said again.
      if (first <= previous.token && ix.word[first] !== ix.word[previous.token]) times.fill(null, ix.word[first]);
    }
    const surprise = Math.max(1, m.score);
    let heard = "";
    for (let u = m.unit - m.heardSpan + 1; u <= m.unit; u++) heard += units[u].word.text;
    const good = Math.min(1, surprise / (m.span > 1 || m.heardSpan > 1 ? Math.min(MAX_WORD, LETTER * heard.length) : surpriseOf(ix, heard)));
    for (let k = 0; k < m.span; k++) {
      put(first + k, start + ((end - start) * k) / m.span, start + ((end - start) * (k + 1)) / m.span, good);
    }
    previous = m;
  }

  // The first and last words, when something was heard in their place.
  const first = part.matches[0], last = part.matches.at(-1)!;
  const edge = (word: number, u: number) => { times[word] = [units[u].start, units[u].end]; quality[word] = 0.2; };
  let fromWord = ix.word[first.token - first.span + 1], toWord = ix.word[last.token] + 1;
  for (let u = first.unit - first.heardSpan, room = Math.min(2, count >> 1); fromWord > 0 && fromWord <= room && u - fromWord + 1 > before; u--) edge(--fromWord, u);
  for (let u = last.unit + 1, room = Math.min(2, count >> 1); toWord < count && count - toWord <= room && u + count - toWord <= after; u++) edge(toWord++, u);
  if (fromPrevious) fromWord = 0;
  if (intoNext) toWord = count;

  let sum = 0, start = Infinity, end = -Infinity;
  for (let w = fromWord; w < toWord; w++) sum += quality[w];
  for (const t of times) if (t) { start = Math.min(start, t[0]); end = Math.max(end, t[1]); }
  return { verse: part.verse, start, end, confidence: Math.min(1, sum / (toWord - fromWord)), fromWord, toWord, times };
}

export function matchRecitation(q: Quran, heard: HeardWord[], onlySurah?: number): Segment[] {
  let ix = indexes.get(q);
  if (!ix) indexes.set(q, ix = buildIndex(q));
  const units = unitsOf(heard);
  if (!units.length) return [];
  let from = 0, to = ix.verse.indexOf(-1);
  if (onlySurah !== undefined) {
    from = ix.home.indexOf(onlySurah);
    to = ix.home.lastIndexOf(onlySurah) + 1;
    if (from < 0) return [];
  }
  const parts = verseParts(q, ix, convincing(q, ix, units, search(ix, units, from, to)));
  const opens = (p?: Part) => !!p && p.verse >= 0 && (q.verses[p.verse].ayah === 0 || p.verse === 0);
  const basmalah = ix.verse.indexOf(-1) + FORMULAS.slice(0, FORMULAS.indexOf(BASMALAH)).join(" ").split(" ").length;
  parts.forEach((part, n) => {
    // The basmalah of a surah said twice: one of the two was taken for the formula.
    const twin = [parts[n + 1], parts[n - 1]].find(opens), shift = part.matches[0].token - ix.word[part.matches[0].token] - basmalah;
    if (part.verse >= 0 || shift || !twin) return;
    const start = twin.matches[0].token - ix.word[twin.matches[0].token];
    parts[n] = { verse: twin.verse, matches: part.matches.map((m) => ({ ...m, token: m.token - basmalah + start })) };
  });
  // A basmalah before something else than the beginning of its surah was only said to begin with.
  for (let n = parts.length - 2; n >= 0; n--) {
    const step = parts[n + 1].verse - parts[n].verse;
    if (opens(parts[n]) && !(step >= 0 && step <= 2)) parts[n].verse = -1;
  }

  // One doubtful word of a next verse at the very end is more likely a stray one.
  const tail = parts.at(-1);
  if (tail && parts.length > 1 && tail.verse >= 0 && tail.matches.length === 1) {
    const [m] = tail.matches, { count } = q.verses[tail.verse];
    if (count > 3 && m.span < 3 && m.score < 0.75 * surpriseOf(ix, units[m.unit].word.text)) parts.pop();
  }

  const segments: Segment[] = [];
  parts.forEach((part, n) => {
    if (part.verse < 0) return;
    const previous = parts[n - 1], next = parts[n + 1];
    const first = part.matches[0], last = part.matches.at(-1)!;
    const before = previous ? previous.matches.at(-1)!.unit : -1, after = next ? next.matches[0].unit - next.matches[0].heardSpan + 1 : units.length;
    const fromPrevious = previous?.verse === part.verse - 1 && !first.fresh, intoNext = next?.verse === part.verse + 1 && !next.matches[0].fresh;
    segments.push(toSegment(q, ix, units, part, before, after, fromPrevious, intoNext));
  });
  return segments;
}
