// Passages with letters garbled, words lost, verses repeated: is the list of verses exactly right? node scripts/score.ts [cases file ...]; SHOW=1 lists the misses
import { readFileSync } from "node:fs";
import { matchRecitation } from "../src/match.ts";
import { readQuran } from "../src/quran.ts";
const q = readQuran(readFileSync(new URL("../public/data/quran-simple.txt", import.meta.url), "utf8"));
const files = process.argv.length > 2 ? process.argv.slice(2) : ["garbled", "unseen", "long"].map((n) => new URL(`../test/cases/${n}.json`, import.meta.url).pathname);
for (const f of files) {
  const groups = new Map<string, { n: number; ok: number; surah: number; ms: number; max: number; bad: string[] }>();
  for (const c of JSON.parse(readFileSync(f, "utf8"))) {
    const g = groups.get(c.group) ?? { n: 0, ok: 0, surah: 0, ms: 0, max: 0, bad: [] }; groups.set(c.group, g);
    const t = performance.now(), got = matchRecitation(q, c.heard).map((s: any) => `${q.verses[s.verse].surah}:${q.verses[s.verse].ayah}`), ms = performance.now() - t;
    g.n++; g.ms += ms; g.max = Math.max(g.max, ms);
    if (got.join() === c.verses.join()) g.ok++; else g.bad.push(`want ${c.verses.slice(0, 8).join(" ")} got ${got.slice(0, 8).join(" ") || "nothing"}`);
    if (got.length && got.every((r: string) => r.split(":")[0] === c.verses[0].split(":")[0])) g.surah++;
  }
  for (const [name, g] of groups) { console.log(`${name}: exact ${g.ok}/${g.n}, right surah ${g.surah}/${g.n}, mean ${(g.ms / g.n).toFixed(0)}ms, max ${g.max.toFixed(0)}ms`); if (process.env.SHOW) g.bad.forEach((b) => console.log("   ", b)); }
}
console.log(`memory ${(process.memoryUsage().rss / 1e6).toFixed(0)}MB`);
