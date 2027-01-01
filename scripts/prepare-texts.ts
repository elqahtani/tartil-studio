// Makes public/data/quran-madinah.txt and en-saheeh.csv from the publishers' own files.
// usage: node scripts/prepare-texts.ts <kfgqpc_hafs_v30.json> <folder with QuranEnc's 1.json to 114.json>
import { readFileSync, writeFileSync } from "node:fs";
import { comparable, readQuran } from "../src/quran.ts";
const [hafs, english] = process.argv.slice(2), data = new URL("../public/data/", import.meta.url);
const q = readQuran(readFileSync(new URL("quran-simple.txt", data), "utf8"));
// Letters that both spellings have: the long a is often a small mark in one and a letter in the other.
const bones = (s: string) => comparable(s.replace(/[\u06E5\u06E6]/g, "").replace(/ـٔ/g, "")).replace(/[ايو]/g, "");
const far = (a: string, b: string) => { let row = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; };
let odd = 0, worst: [number, string][] = [];
const lines: string[] = [];
for (const r of JSON.parse(readFileSync(hafs, "utf8").replace(/^\uFEFF/, ""))) {
  const v = q.verses.find((v) => v.surah === r.sura_no && v.ayah === r.aya_no)!, simple = q.words.slice(v.first, v.first + v.count);
  const text: string = r.aya_text_unicode.replace(/\s*\u06DD[\u0660-\u0669]+\s*$/, "").trim(), units: string[] = [];
  for (const w of text.split(/[\s\u00A0]+/)) units.at(-1) === "۞" ? units.push(units.pop() + "\u00A0" + w) : units.push(w);
  // Which simple word each unit begins with. A unit stands for one to three of them.
  const n = units.length, m = simple.length, cost = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity)), from = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0)); cost[0][0] = 0;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) for (let k = 1; k <= 3 && k <= j; k++) { const c = cost[i - 1][j - k] + far(bones(units[i - 1]), bones(simple.slice(j - k, j).join(""))) + (k - 1) * 0.3 + far(comparable(units[i - 1]), comparable(simple.slice(j - k, j).join(""))) * 0.01; if (c < cost[i][j]) { cost[i][j] = c; from[i][j] = j - k; } }
  if (!Number.isFinite(cost[n][m])) throw new Error(`no way to match ${v.surah}:${v.ayah}: ${n} units, ${m} words`);
  const begins: number[] = []; for (let i = n, j = m; i > 0; i--) begins.unshift((j = from[i][j]));
  if (n !== m) { odd++; } begins.forEach((b, i) => { const c = far(bones(units[i]), bones(simple.slice(b, begins[i + 1] ?? m).join(""))); if (c > 0) worst.push([c, `${v.surah}:${v.ayah} ${units[i]} = ${simple.slice(b, begins[i + 1] ?? m).join(" ")}`]); });
  lines.push(`${v.surah}|${v.ayah}|${units.join(" ")}${n === m ? "" : `|${begins.join(",")}`}`);
}
const stray = lines.filter((l) => { const [s, a, , b] = l.split("|"); if (!b) return false; const v = q.verses.find((v) => v.surah === +s && v.ayah === +a)!, at = b.split(",").map(Number); return at.some((x, i) => i > 0 && x - at[i - 1] > 1 && ["يا", "ويا"].includes(comparable(q.words[v.first + x - 1]))); });
if (stray.length) throw new Error(`a calling word ends a unit: ${stray[0]}`);
writeFileSync(new URL("quran-madinah.txt", data), lines.join("\n") + "\n\n# Text: King Fahd Glorious Quran Printing Complex, Hafs, version 3.0, https://qurancomplex.gov.sa/quran-developer-platform\n# surah|ayah|text|index in the Tanzil text of the word each word begins with, where the two are divided differently\n");
const rows: string[] = ["# Saheeh International, Noor International Center, version 1.1.2, https://quranenc.com/en/browse/english_saheeh"];
for (let s = 1; s <= 114; s++) for (const a of JSON.parse(readFileSync(`${english}/${s}.json`, "utf8")).result) rows.push(`${rows.length},${a.sura},${a.aya},"${a.translation.replaceAll('"', '""')}"`);
writeFileSync(new URL("en-saheeh.csv", data), rows.join("\n") + "\n");
worst.sort((a, b) => b[0] - a[0]); console.log(lines.length, "verses,", odd, "divided differently;", worst.length, "words differ in letters; largest:"); console.log(worst.slice(0, 25).map(([c, t]) => `${c} ${t}`).join("\n")); console.log(rows.length - 1, "english");
