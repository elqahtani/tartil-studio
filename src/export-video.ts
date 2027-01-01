import { ALL_FORMATS, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, CanvasSource, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec } from "mediabunny";
import type { Cue } from "./cues.ts";
import { composeFrame, sizeOf, type Framing } from "./frame.ts";
import { loadFonts } from "./fonts.ts";
import type { Look } from "./look.ts";

export interface VideoJob { file: File; cues: Cue[]; look: Look; framing: Framing; onProgress: (p: number) => void; signal: AbortSignal; /** only this part, in seconds of the recording */ part?: { start: number; end: number } }
/** The surah being recited; it stays during pauses. */
export const cornerAt = (cues: Cue[], t: number) => (cues.findLast((c) => c.reference && c.start <= t) ?? cues.find((c) => c.reference))?.reference.replace("QS. ", "") ?? "";
export const cueAt = (cues: Cue[], t: number) => cues.findLast((c) => c.start <= t && t < c.end);

export async function exportVideo({ file, cues, look, framing, onProgress, signal, part }: VideoJob): Promise<Blob> {
  await document.fonts.load("40px Amiri", "بسم");
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const video = await input.getPrimaryVideoTrack(), canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!;
  const stopped = () => { if (signal.aborted) throw new DOMException("Dibatalkan", "AbortError"); };
  await loadFonts(look, cues);
  const out = sizeOf(framing.ratio, video ? [await video.getDisplayWidth(), await video.getDisplayHeight()] : null);
  [canvas.width, canvas.height] = out;
  if (video) {
    const conversion = await Conversion.init({
      input, output, tracks: "primary", trim: part,
      video: {
        forceTranscode: true, codec: "avc", quality: QUALITY_HIGH, processedWidth: out[0], processedHeight: out[1],
        process: (sample) => {
          const t = sample.timestamp + (part?.start ?? 0); // the time of a part begins at 0
          composeFrame(ctx, out, { size: [sample.displayWidth, sample.displayHeight], draw: (c, x, y, w, h) => sample.draw(c, x, y, w, h) }, cueAt(cues, t), t, look, framing, cornerAt(cues, t));
          return canvas;
        },
      },
    });
    if (!conversion.isValid) throw new Error("Video ini tidak bisa dikonversi di browser ini.");
    conversion.onProgress = onProgress;
    const cancel = () => void conversion.cancel(); signal.addEventListener("abort", cancel);
    try { await conversion.execute(); } catch (e) { stopped(); throw e; } finally { signal.removeEventListener("abort", cancel); }
    stopped();
  } else {
    const audio = await input.getPrimaryAudioTrack(); if (!audio) throw new Error("File ini tidak punya suara.");
    const [vc, ac] = await Promise.all([getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width: out[0], height: out[1] }), getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 2, sampleRate: 48000 })]);
    if (!vc || !ac) throw new Error("Browser ini tidak bisa membuat MP4. Gunakan Chrome atau Edge terbaru.");
    const picture = new CanvasSource(canvas, { codec: vc, quality: QUALITY_HIGH }), sound = new AudioSampleSource({ codec: ac, quality: QUALITY_HIGH, transform: { numberOfChannels: 2, sampleRate: 48000 } });
    output.addVideoTrack(picture); output.addAudioTrack(sound); await output.start();
    const from = part?.start ?? 0, length = Math.min(part?.end ?? Infinity, await audio.computeDuration()) - from;
    // A frame wherever the picture changes, and at least one a second so that players can seek.
    const times = [...new Set([0, ...cues.flatMap((c) => [c.start - from, c.end - from]), ...Array.from({ length: Math.ceil(length) }, (_, i) => i)].filter((t) => t >= 0 && t < length).map((t) => Math.round(t * 30)))].sort((a, b) => a - b).map((f) => f / 30);
    let drawn = 0;
    const drawUntil = async (t: number) => {
      for (; drawn < times.length && times[drawn] <= t; drawn++) {
        stopped(); const at = times[drawn];
        const t = from + at + 0.02; composeFrame(ctx, out, null, cueAt(cues, t), t, look, framing, cornerAt(cues, t));
        await picture.add(at, (times[drawn + 1] ?? length) - at);
      }
    };
    for await (const whole of new AudioSampleSink(audio).samples(part?.start, part?.end)) {
      // The first and the last one may reach beyond the part.
      const { timestamp, sampleRate, numberOfFrames } = whole, a = part ? Math.max(0, Math.round((from - timestamp) * sampleRate)) : 0, b = part ? Math.min(numberOfFrames, Math.round((from + length - timestamp) * sampleRate)) : numberOfFrames;
      if (a >= b) { whole.close(); continue; }
      const sample = a || b < numberOfFrames ? whole.trim(a, b) : whole; if (sample !== whole) whole.close();
      if (part) sample.setTimestamp(Math.max(0, sample.timestamp - from));
      const t = sample.timestamp; await drawUntil(t); await sound.add(sample); sample.close(); onProgress(t / length);
    }
    await drawUntil(Infinity); await output.finalize();
  }
  return new Blob([target.buffer!], { type: "video/mp4" });
}
