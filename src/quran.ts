export interface Verse { surah: number; ayah: number; text: string; first: number; count: number }
export interface Quran { verses: Verse[]; words: string[] }
export type Madinah = Map<string, { text: string; at: number }[]>;

const BASMALAH_WORDS = 4;

export function readQuran(source: string): Quran {
  const verses: Verse[] = [], words: string[] = [];
  const add = (surah: number, ayah: number, own: string[]) => {
    verses.push({ surah, ayah, text: own.join(" "), first: words.length, count: own.length });
    for (const w of own) words.push(w);
  };
  for (const line of source.split("\n")) {
    const row = /^(\d+)\|(\d+)\|(.*)$/.exec(line.trim());
    if (!row) continue;
    const surah = +row[1], ayah = +row[2];
    let own = row[3].trim().split(/ +/);
    if (ayah === 1 && surah !== 1 && surah !== 9) {
      add(surah, 0, own.slice(0, BASMALAH_WORDS));
      own = own.slice(BASMALAH_WORDS);
    }
    add(surah, ayah, own);
  }
  return { verses, words };
}

const VOWELS = /[\u0640\u064b-\u065f\u06d6-\u06e4\u06e8-\u06ed\u08f0-\u08f2]/g; // and tatweel, pause marks
// Words that everyday spelling writes without the alef that the small alef (U+0670) stands for.
const SILENT_ALEF: [RegExp, string][] = [[/رحمان/, "رحمن"], [/ذال/, "ذل"], [/لاكن/, "لكن"], [/ها(?=ذ|ول|كذ)/, "ه"], [/ولايك/, "وليك"], [/(?<![صو])لاه/, "له"]];

export function comparable(word: string): string {
  let s = word.normalize("NFC");
  const small = s.includes("\u0670");
  if (small) s = s.replace(/[وى]\u0670(?=.*[\u0621-\u064a])/g, "ا").replace(/ى\u0670/g, "ي").replace(/\u0670/g, "ا"); // الصلوٰة, التورىٰة
  s = s
    .replace(/\u0640[\u06e0-\u06ed]*([\u064b-\u0650\u08f0-\u08f2]?)\u0651?\u0654/g, (_, vowel, at, all) => /[\u064f\u0650]/.test(vowel) || /ي[\u064b-\u0653\u06e1]*$/.test(all.slice(0, at)) ? "ي" : "ا") // hamza without a letter to sit on
    .replace(/(?<=\u0650)ء(?=\u064f?و)/g, "ي") // يستهزءون
    .replace(/(?<![اآ][\u0653]?)ء(?=\u064e[أ-ي]|\u0650[ب-ي])(?!\u064eا)/g, "ا") // ءأنتم, أءذا, أرءيتم
    .replace(/[\u06e5\u06e6][\u0653\u06d6-\u06ed]*$/, "").replace(/\u06e5/g, "و").replace(/[\u06e6\u06e7]/g, "ي")
    .replace(VOWELS, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ؤ/g, "و").replace(/[ئىی]/g, "ي").replace(/ک/g, "ك").replace(/ة/g, "ه")
    .replace(/[^\u0627-\u064a]/g, "")
    .replace(/(?<=.)اا/g, "ا").replace(/وا$/, "و").replace(/لل(?=[يا])/, "ل"); // يتلوا, اليل
  if (small) for (const [long, short] of SILENT_ALEF) s = s.replace(long, short);
  return s;
}

export function readMadinah(source: string): Madinah {
  const verses: Madinah = new Map();
  for (const line of source.split("\n")) {
    const [surah, ayah, text, indexes] = line.replace(/\r$/, "").split("|");
    if (!/^\d+$/.test(surah) || !text) continue;
    const at = indexes?.trim() ? indexes.split(",").map(Number) : undefined;
    verses.set(`${surah}:${ayah}`, text.split(" ").filter(Boolean).map((text, i) => ({ text, at: at ? at[i] : i })));
  }
  return verses;
}

function* csvRows(csv: string): Generator<string[]> {
  const field = /("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/y;
  let row: string[] = [];
  while (field.lastIndex < csv.length) {
    const m = field.exec(csv);
    if (!m) return;
    row.push(m[1].startsWith('"') ? m[1].slice(1, -1).replace(/""/g, '"') : m[1]);
    if (m[2] !== ",") { yield row; row = []; }
  }
}

export function readTranslation(csv: string): Map<string, string> {
  const verses = new Map<string, string>();
  for (const [id, surah, ayah, text] of csvRows(csv.replace(/^\ufeff/, ""))) {
    if ([id, surah, ayah].every((n) => /^\d+$/.test(n ?? "")) && text !== undefined) verses.set(`${surah}:${ayah}`, text.replace(/\[\d+\]/g, "").trim());
  }
  return verses;
}
