import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { ArabicRecognizer, gunzip, type HeardWord } from "../src/asr-engine.ts";
const r = (f: string) => new Uint8Array(readFileSync(new URL(`../public/engine/${f}`, import.meta.url)));
const asr = await ArabicRecognizer.load(r("tinyasr.wasm"), await gunzip(r("ar.tzf.gz")), await gunzip(r("silero_vad.onnx.gz")));
const dir = new URL("../test/audio/", import.meta.url).pathname;
for (const f of readdirSync(dir).filter((f) => f.endsWith(".f32") && (process.argv.length < 3 || process.argv.slice(2).some((a) => f.startsWith(a))))) {
  const b = readFileSync(dir + f), pcm = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const t = performance.now(), s = asr.open(4), words: HeardWord[] = [];
  for (let i = 0; i < pcm.length; i += 80000) words.push(...s.push(pcm.slice(i, i + 80000)));
  words.push(...s.finish()); s.close();
  const sec = (performance.now() - t) / 1000;
  writeFileSync(dir + f.replace(".f32", ".heard.json"), JSON.stringify(words));
  console.log(f, `${(pcm.length / 16000).toFixed(0)}s in ${sec.toFixed(1)}s`, words.length, "words");
}
