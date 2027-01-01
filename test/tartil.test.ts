import { layOutVerse } from "../src/look.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clipsOf, cuesIn, DEFAULT_PLAN, moveEnd, planStarts } from "../src/clipper.ts";
import { cuesOf, DEFAULT_LENGTH, pieces } from "../src/cues.ts";
import { toSrt } from "../src/formats.ts";
import { matchRecitation } from "../src/match.ts";
import { readMadinah, readQuran, readTranslation } from "../src/quran.ts";
import { to16k } from "../src/to16k.ts";
import { SURAHS } from "../src/surahs.ts";
const file = (n: string) => readFileSync(new URL(`../public/data/${n}`, import.meta.url), "utf8");
const q = readQuran(file("quran-simple.txt")), meanings = readTranslation(file("id-kemenag.csv"));
const hear = (text: string) => text.split(" ").map((text, i) => ({ text, start: i, end: i + 0.8 }));
const refs = (text: string, surah?: number) => matchRecitation(q, hear(text), surah).map((s) => `${q.verses[s.verse].surah}:${q.verses[s.verse].ayah}`).join(" ");

test("the whole text and its translation are read", () => {
  assert.equal(q.verses.filter((v) => v.ayah > 0).length, 6236); assert.equal(meanings.size, 6236); assert.equal(SURAHS.length, 114);
});
test("isti'adzah, disjoined letters and amin", () => {
  assert.equal(refs("أعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم الف لام ميم ذلك الكتاب لا ريب فيه هدى للمتقين"), "2:0 2:1 2:2");
  assert.equal(refs("صراط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين آمين"), "1:7");
});
test("two surahs in one recording, and a verse said twice", () => {
  assert.equal(refs("قل هو الله أحد الله الصمد لم يلد ولم يولد ولم يكن له كفوا أحد قل أعوذ برب الفلق من شر ما خلق"), "112:1 112:2 112:3 112:4 113:1 113:2");
  assert.equal(refs("إنا أعطيناك الكوثر فصل لربك وانحر فصل لربك وانحر إن شانئك هو الأبتر"), "108:1 108:2 108:2 108:3");
});
test("speech that is no Qur'an gives nothing", () => assert.equal(refs("السلام عليكم ورحمة الله وبركاته أيها الإخوة نرحب بكم في هذا البرنامج الجديد"), ""));
test("other Arabic speech gives nothing either", () => {
  for (const t of ["الحمد لله والصلاة والسلام على رسول الله وعلى آله وصحبه أجمعين", "نتحدث اليوم عن أهمية القراءة في حياة الإنسان وكيف نختار الكتب المناسبة لأطفالنا", "سبحان الله والحمد لله ولا إله إلا الله والله أكبر"]) assert.equal(refs(t), "", t);
});
test("the longest verse is divided without losing a word", () => {
  const verse = q.verses.findIndex((v) => v.surah === 2 && v.ayah === 282), v = q.verses[verse];
  const cues = cuesOf(q, meanings, [{ id: "a", verse, start: 0, end: 300, confidence: 1, fromWord: 0, toWord: v.count, times: Array(v.count).fill(null) }], { length: DEFAULT_LENGTH, meaning: true, reference: true, number: true, surahNames: SURAHS });
  assert.equal(cues.map((c) => c.arabic).join(" "), v.text); assert.equal(cues.map((c) => c.meaning).join(" ").replace(/\s+/g, " "), meanings.get("2:282")!.replace(/\s+/g, " "));
  assert.ok(cues.every((c, i) => c.end > c.start && (!i || c.start >= cues[i - 1].end - 1e-9) && c.meaning)); assert.match(toSrt(cues), /^1\n00:00:00,000 --> /);
});
test("resampling keeps length and pitch", () => {
  const next = to16k(44100), out: number[] = [];
  const tone = Float32Array.from({ length: 44100 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 44100));
  for (let i = 0; i < tone.length; i += 1024) out.push(...next(tone.slice(i, i + 1024))); out.push(...next(new Float32Array(0), true));
  assert.ok(Math.abs(out.length - 16000) < 20); for (let i = 200; i < 15800; i++) assert.ok(Math.abs(out[i] - Math.sin((2 * Math.PI * 440 * i) / 16000)) < 0.01);
});

test("pieces keep to the limit, are even, and give way to the shortest time", () => {
  const sizes = (cuts: number[], n: number) => [...cuts, n].map((c, i) => c - (cuts[i - 1] ?? 0));
  for (let n = 1; n <= 128; n++) for (const max of [1, 4, 12, 30]) { const s = sizes(pieces(Array(n).fill(1), max, 999, (k) => k % 3), n); assert.equal(s.length, Math.ceil(n / max)); assert.ok(s.every((x) => x > 0 && x <= max)); }
  assert.deepEqual(pieces(Array(10).fill(1), 6, 99, (k) => (k === 4 ? 2 : 0)), [4]);
  assert.equal(pieces(Array(10).fill(1), 1, 3, () => 0).length, 2);
  assert.deepEqual(pieces([5, 90, 5], 50, 99, () => 0), [1, 2]);
});

test("every length shows all the words, once and in order", () => {
  const verse = q.verses.findIndex((v) => v.surah === 2 && v.ayah === 255), v = q.verses[verse];
  const a = { id: "a", verse, start: 0, end: 60, confidence: 1, fromWord: 0, toWord: v.count, times: Array(v.count).fill(null) };
  for (const by of ["ayat", "kata", "huruf"] as const) {
    const cues = cuesOf(q, meanings, [a], { length: { by, words: 4, letters: 30, minSeconds: 0.5 }, meaning: true, reference: true, number: true, surahNames: SURAHS });
    assert.equal(cues.map((c) => c.arabic).join(" "), q.words.slice(v.first, v.first + v.count).join(" "));
    assert.ok(cues.every((c) => c.starts.length === c.arabic.split(" ").length && c.end > c.start));
    if (by === "ayat") assert.equal(cues.length, 1);
  }
});

test("the verse number is never alone on a line, and lines are even", () => {
  const measure = (t: string) => t.length, mark = "(286)";
  assert.deepEqual(layOutVerse(measure, "aaaa bbbb cccc dddd", mark, 30), { lines: ["aaaa bbbb cccc dddd (286)"], scale: 1 });
  const shrunk = layOutVerse(measure, "aaaa bbbb cccc dddd", mark, 22); assert.equal(shrunk.lines.length, 1); assert.ok(shrunk.scale < 1 && 25 * shrunk.scale <= 22);
  assert.deepEqual(layOutVerse(measure, "aaaa bbbb cccc dddd", mark, 19), { lines: ["aaaa bbbb cccc", "dddd (286)"], scale: 1 });
  for (const v of q.verses) for (const room of [25, 60]) {
    const text = q.words.slice(v.first, v.first + v.count).join(" "), { lines, scale } = layOutVerse(measure, text, mark, room);
    assert.equal(lines.join(" "), `${text} ${mark}`); assert.ok(scale >= 0.79 && scale <= 1);
    assert.notEqual(lines.at(-1), mark); assert.ok(lines.every((l) => l.length * scale <= room + 1e-6 || !l.replace(` ${mark}`, "").includes(" ")));
  }
});

test("one line of Arabic and two of meaning", () => {
  const verse = q.verses.findIndex((v) => v.surah === 2 && v.ayah === 282), v = q.verses[verse], ruler = { arabic: (t: string) => t.length / 60, meaning: (t: string) => t.length / 42, second: (t: string) => t.length / 60 };
  const cues = cuesOf(q, meanings, [{ id: "a", verse, start: 0, end: 400, confidence: 1, fromWord: 0, toWord: v.count, times: Array(v.count).fill(null) }], { length: { by: "baris", words: 1, letters: 1, minSeconds: 1 }, ruler, mark: "circle", meaning: true, reference: true, number: true, surahNames: SURAHS });
  assert.ok(cues.every((c) => c.arabic.length <= 60), "arabic"); assert.equal(cues.map((c) => c.arabic).join(" "), q.words.slice(v.first, v.first + v.count).join(" "));
  const long = cues.filter((c) => c.meaning.length > 84).length; assert.ok(long <= cues.length * 0.1, `${long} of ${cues.length} meanings over two lines`);
  assert.equal(cues.at(-1)!.number, "\u06DD٢٨٢"); assert.ok(cues.slice(0, -1).every((c) => !c.number));
});

test("the Madinah spelling covers every verse and keeps its timing", () => {
  const madinah = readMadinah(readFileSync(new URL("../public/data/quran-madinah.txt", import.meta.url), "utf8")), english = readTranslation(readFileSync(new URL("../public/data/en-saheeh.csv", import.meta.url), "utf8"));
  assert.equal(madinah.size, 6236); assert.equal(english.size, 6236);
  const ayahs = q.verses.map((v, verse) => ({ id: String(verse), verse, start: verse * 1000, end: verse * 1000 + 900, confidence: 1, fromWord: 0, toWord: v.count, times: Array.from({ length: v.count }, (_, k) => [verse * 1000 + k, verse * 1000 + k + 0.5] as [number, number]) }));
  const cues = cuesOf(q, meanings, ayahs, { length: DEFAULT_LENGTH, madinah, english, meaning: true, reference: true, number: true, mark: "circle", surahNames: SURAHS });
  const shown = new Map<number, string[]>(); for (const c of cues) { const v = Math.floor(c.start / 1000); shown.set(v, [...(shown.get(v) ?? []), c.arabic]); assert.equal(c.starts.length, c.arabic.split(" ").length); assert.ok(c.end > c.start && c.second); }
  q.verses.forEach((v, i) => assert.equal(shown.get(i)!.join(" "), madinah.get(v.ayah ? `${v.surah}:${v.ayah}` : "1:1")!.map((u) => u.text).join(" ")));
  // "ya ayyuha" is one word here and two there: the next one still begins when it is heard
  const verse = q.verses.findIndex((v) => v.surah === 2 && v.ayah === 21); assert.deepEqual(cues.find((c) => c.start === verse * 1000)!.starts.slice(0, 3).map((t) => t - verse * 1000), [0, 2, 3]);
});

test("a recitation is cut into videos of so many verses", () => {
  const say = (...refs: [number, number][]) => refs.map(([surah, ayah], i) => { const verse = q.verses.findIndex((v) => v.surah === surah && v.ayah === ayah), n = q.verses[verse].count; return { id: `v${i}`, verse, start: i * 10 + 1, end: i * 10 + 9, confidence: 1, fromWord: 0, toWord: n, times: Array(n).fill(null) }; });
  const upTo = (surah: number, n: number, from = 0): [number, number][] => Array.from({ length: n - from + 1 }, (_, i) => [surah, from + i]);
  const cut = (ayahs: ReturnType<typeof say>, plan = {}) => clipsOf(q, ayahs, planStarts(q, ayahs, { ...DEFAULT_PLAN, ...plan }), ayahs.length * 10, SURAHS), ranges = (c: ReturnType<typeof cut>) => c.map((x) => `${x.surah} ${x.range}`).join(", ");
  // 40 verses and a basmalah, which is not counted, give 8 videos of 5
  const forty = say(...upTo(55, 40)), eight = cut(forty); assert.equal(eight.length, 8); assert.ok(eight.every((c) => c.count === 5)); assert.equal(eight[0].range, "1–5"); assert.equal(eight[0].ayahs.length, 6); assert.equal(eight[7].range, "36–40");
  assert.deepEqual(eight.flatMap((c) => c.ayahs), forty);
  assert.ok(eight.every((c, i) => c.start < c.ayahs[0].start && c.end > c.ayahs.at(-1)!.end && (!i || (c.start >= eight[i - 1].ayahs.at(-1)!.end && eight[i - 1].end <= c.ayahs[0].start))));
  assert.equal(ranges(cut(say(...upTo(55, 12, 1)))), "Ar-Rahman 1–5, Ar-Rahman 6–10, Ar-Rahman 11–12"); assert.equal(ranges(cut(say(...upTo(55, 12, 1)), { joinRest: true })), "Ar-Rahman 1–5, Ar-Rahman 6–12");
  // surahs apart or together, a verse said twice, and one short surah that has nothing before it to join
  const short = say(...upTo(112, 4), ...upTo(113, 5), ...upTo(114, 6)); assert.equal(ranges(cut(short)), "Al-Ikhlas 1–4, Al-Falaq 1–5, An-Nas 1–5, An-Nas 6"); assert.equal(ranges(cut(short, { joinRest: true })), "Al-Ikhlas 1–4, Al-Falaq 1–5, An-Nas 1–6");
  assert.equal(ranges(cut(short, { bySurah: false, size: 15 })), "Al-Ikhlas – An-Nas 1 – 6"); assert.equal(cut(say([108, 1], [108, 2], [108, 2], [108, 3]), { size: 2 })[0].ayahs.length, 3);
  // the end is moved by hand, until the next video is empty
  let starts = planStarts(q, short, DEFAULT_PLAN); const now = () => ranges(clipsOf(q, short, starts, 999, SURAHS)), falaq = starts[1], nas = starts[2];
  starts = moveEnd(q, short, starts, falaq, -1); assert.equal(now(), "Al-Ikhlas 1–4, Al-Falaq 1–4, Al-Falaq – An-Nas 5 – 5, An-Nas 6"); starts = moveEnd(q, short, starts, falaq, 1); assert.equal(now(), "Al-Ikhlas 1–4, Al-Falaq 1–5, An-Nas 1–5, An-Nas 6");
  starts = moveEnd(q, short, starts, nas, 1); assert.equal(now(), "Al-Ikhlas 1–4, Al-Falaq 1–5, An-Nas 1–6"); assert.deepEqual(moveEnd(q, short, starts, nas, 1), starts);
  const cues = cuesOf(q, meanings, forty, { length: DEFAULT_LENGTH, meaning: true, reference: true, number: true, surahNames: SURAHS }); assert.deepEqual(eight.flatMap((c) => cuesIn(cues, c)), cues);
});
