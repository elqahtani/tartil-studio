// Scores verse recognition against recordings whose verse starts are known. Needs scripts/transcribe.ts first.
import { readFileSync, readdirSync } from "node:fs";
import { readQuran } from "../src/quran.ts";
import { matchRecitation } from "../src/match.ts";
import { Loudness, snapToVoice, voiced, RATE } from "../src/onsets.ts";
const q = readQuran(readFileSync(new URL("../public/data/quran-simple.txt", import.meta.url), "utf8"));
const dir = new URL("../test/audio/", import.meta.url).pathname;
const errors: number[] = [];
for (const f of readdirSync(dir).filter((f) => f.endsWith(".heard.json"))) {
  const name = f.replace(".heard.json", ""), surah = +name.split("-")[1];
  const truth = readFileSync(dir + name + ".truth", "utf8").trim().split("\n").map((l) => l.split(" ").map(Number));
  const b = readFileSync(dir + name + ".f32"), loud = new Loudness();
  loud.push(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
  const t = performance.now(), found = matchRecitation(q, JSON.parse(readFileSync(dir + f, "utf8"))), ms = performance.now() - t;
  const snapped = snapToVoice(found, loud.db), v = voiced(loud.db);
  const got = found.map((s) => `${q.verses[s.verse].surah}:${q.verses[s.verse].ayah}`), want = truth.map(([a]) => `${surah}:${a}`);
  const ok = got.join() === want.join(), e: number[] = [];
  if (ok) truth.forEach(([, at], k) => { let i = Math.round(at * RATE); while (i < v.length && !v[i]) i++; e.push(snapped[k].start - i / RATE); });
  errors.push(...e);
  const abs = e.map(Math.abs).sort((x, y) => x - y);
  console.log(ok ? "OK  " : "FAIL", name, `${got.length}/${want.length}`, `${ms.toFixed(0)}ms`, ok ? `median ${abs[abs.length >> 1].toFixed(2)}s max ${abs.at(-1)!.toFixed(2)}s` : `\n  got  ${got.join(" ")}\n  want ${want.join(" ")}`, "minconf", Math.min(...found.map((s) => s.confidence)).toFixed(2));
}
const a = errors.map(Math.abs).sort((x, y) => x - y);
console.log(`starts: n=${a.length} median ${a[a.length >> 1]?.toFixed(2)} p90 ${a[Math.floor(a.length * 0.9)]?.toFixed(2)} max ${a.at(-1)?.toFixed(2)}`);
