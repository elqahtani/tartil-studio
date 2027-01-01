// Everything heavy happens here: decoding the file, recognising speech, finding verses. Nothing leaves the device.
import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from "mediabunny";
import { ArabicRecognizer, gunzip, type HeardWord } from "./asr-engine.ts";
import { matchRecitation, type Segment } from "./match.ts";
import { Loudness, snapToVoice } from "./onsets.ts";
import { readQuran } from "./quran.ts";
import { to16k } from "./to16k.ts";

export type FromWorker =
  | { type: "status"; text: string; done: number }
  | { type: "verses"; segments: Segment[]; final: boolean; seconds: number; took: number; /** loudness, ten values a second, 0 to 99 */ peaks: number[] }
  | { type: "error"; text: string };
const peaksOf = (db: number[]) => { const out: number[] = []; for (let i = 0; i < db.length; i += 5) out.push(Math.round(Math.max(0, Math.min(99, (Math.max(...db.slice(i, i + 5)) + 55) * 2.2)))); return out; };
const say = (m: FromWorker) => postMessage(m);

/** How many files the build divides the model into; see vite.config.ts. */
declare const MODEL_PARTS: number;
async function load(url: string, onBytes: (n: number) => void, files = 1): Promise<Uint8Array> {
  const cache = await caches.open("tartil-engine-1").catch(() => null);
  const kept = await cache?.match(url); if (kept) return new Uint8Array(await kept.arrayBuffer());
  const parts: Uint8Array[] = [];
  for (let i = 1; i <= files; i++) {
    const name = files > 1 ? `${url}.${i}` : url, response = await fetch(name);
    if (!response.ok || !response.body) throw new Error(`Gagal mengunduh ${name} (${response.status})`);
    const reader = response.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); onBytes(value.length); }
  }
  const blob = new Blob(parts as BlobPart[]);
  await cache?.put(url, new Response(blob)).catch(() => {});
  return new Uint8Array(await blob.arrayBuffer());
}

onmessage = async ({ data }: MessageEvent<{ file: File; surah?: number; beam: number; base: string }>) => {
  try {
    const { file, surah, beam, base } = data, began = performance.now();
    let bytes = 0;
    const count = (n: number) => { bytes += n; say({ type: "status", text: `Mengunduh model suara (sekali saja) · ${(bytes / 1e6).toFixed(0)} dari 34 MB`, done: Math.min(1, bytes / 34.1e6) }); };
    say({ type: "status", text: "Menyiapkan mesin suara", done: 0 });
    const [wasm, model, vad, text] = await Promise.all([load(`${base}engine/tinyasr.wasm`, count), load(`${base}engine/ar.tzf.gz`, count, MODEL_PARTS), load(`${base}engine/silero_vad.onnx.gz`, count), fetch(`${base}data/quran-simple.txt`).then((r) => r.text())]);
    const quran = readQuran(text);
    const asr = await ArabicRecognizer.load(wasm, await gunzip(model), await gunzip(vad));
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("File ini tidak punya suara.");
    if (!(await track.canDecode())) throw new Error(`Browser ini tidak bisa membaca audio ${track.codec ?? "dalam file ini"}. Coba MP4, MP3, atau WAV.`);
    const total = await track.computeDuration(), first = Math.max(0, await track.getFirstTimestamp());
    const session = asr.open(beam), heard: HeardWord[] = [], loud = new Loudness();
    let convert: ReturnType<typeof to16k> | null = null, queue: Float32Array[] = [], queued = 0, seconds = 0, matchedAt = 0, matchCost = 0;
    const flush = () => {
      const pcm = new Float32Array(queued); let at = 0; for (const q of queue) { pcm.set(q, at); at += q.length; }
      queue = []; queued = 0; if (!pcm.length) return;
      loud.push(pcm); heard.push(...session.push(pcm)); seconds += pcm.length / 16000;
      say({ type: "status", text: "Mendengarkan bacaan", done: Math.min(0.99, seconds / total) });
      // Following the verses again may take a tenth of the time at most.
      if (heard.length > 3 && performance.now() - matchedAt > Math.max(1500, matchCost * 10)) {
        const t = performance.now(); say({ type: "verses", segments: snapToVoice(matchRecitation(quran, heard, surah), loud.db), final: false, seconds, took: 0, peaks: peaksOf(loud.db) });
        matchedAt = performance.now(); matchCost = matchedAt - t;
      }
    };
    const feed = (pcm: Float32Array) => { queue.push(pcm); queued += pcm.length; if (queued >= 16000 * 8) flush(); };
    if (first > 0.02) feed(new Float32Array(Math.round(first * 16000)));
    for await (const sample of new AudioSampleSink(track).samples()) {
      const n = sample.numberOfFrames, mono = new Float32Array(n), plane = new Float32Array(n);
      for (let c = 0; c < sample.numberOfChannels; c++) { sample.copyTo(plane, { planeIndex: c, format: "f32-planar" }); for (let i = 0; i < n; i++) mono[i] += plane[i] / sample.numberOfChannels; }
      convert ??= to16k(sample.sampleRate);
      sample.close(); feed(convert(mono));
    }
    if (convert) feed(convert(new Float32Array(0), true));
    flush(); heard.push(...session.finish()); session.close();
    const segments = snapToVoice(matchRecitation(quran, heard, surah), loud.db);
    say({ type: "verses", segments, final: true, seconds, took: (performance.now() - began) / 1000, peaks: peaksOf(loud.db) });
  } catch (e) { say({ type: "error", text: e instanceof Error ? e.message : String(e) }); }
};
