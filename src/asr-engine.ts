// Thin wrapper around the stock TinyASR WebAssembly build (Apache-2.0, github.com/dkaraush/tinyasr).
export interface HeardWord { text: string; start: number; end: number }

type Exports = Record<string, (...args: number[]) => number> & { memory: WebAssembly.Memory };

export async function gunzip(data: Uint8Array): Promise<Uint8Array> {
  if (data[0] !== 0x1f || data[1] !== 0x8b) return data; // a server may already have decoded it
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class ArabicRecognizer {
  private x: Exports;
  private model: number;
  private constructor(x: Exports, model: number) { this.x = x; this.model = model; }

  static async load(wasm: Uint8Array, model: Uint8Array, vad: Uint8Array): Promise<ArabicRecognizer> {
    const { instance } = await WebAssembly.instantiate(wasm as BufferSource, { env: { now: () => performance.now() / 1000 } });
    const x = instance.exports as unknown as Exports;
    const self = new ArabicRecognizer(x, 0);
    const a = self.put(model), v = self.put(vad), err = x.tinyasr_alloc(512);
    self.model = x.tinyasr_load(a, model.length, v, vad.length, err, 512);
    const reason = self.model ? "" : self.str(err);
    x.tinyasr_dealloc(a, model.length); x.tinyasr_dealloc(v, vad.length); x.tinyasr_dealloc(err, 512);
    if (!self.model) throw new Error(`Model suara gagal dimuat: ${reason}`);
    return self;
  }

  // Memory may grow during any call, so a view is never kept.
  private put(bytes: Uint8Array): number {
    const p = this.x.tinyasr_alloc(bytes.length);
    new Uint8Array(this.x.memory.buffer).set(bytes, p);
    return p;
  }
  private str(p: number): string {
    const mem = new Uint8Array(this.x.memory.buffer);
    return new TextDecoder().decode(mem.slice(p, mem.indexOf(0, p)));
  }

  /** Opens a recognition that is fed 16 kHz mono sound piece by piece. */
  open(beam = 4) {
    const x = this.x;
    const lang = this.put(new TextEncoder().encode("ar\0")), err = x.tinyasr_alloc(512);
    const file = x.tinyasr_file_new(this.model, lang, beam, err, 512);
    const reason = file ? "" : this.str(err);
    x.tinyasr_dealloc(lang, 3); x.tinyasr_dealloc(err, 512);
    if (!file) throw new Error(`Pengenalan suara gagal dimulai: ${reason}`);
    const drain = (): HeardWord[] => {
      const out: HeardWord[] = [];
      for (let p; (p = x.tinyasr_file_next(file)); ) out.push(...(JSON.parse(this.str(p)) as HeardWord[]));
      return out;
    };
    return {
      push: (pcm: Float32Array): HeardWord[] => {
        const p = this.put(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
        x.tinyasr_file_push(file, p, pcm.length);
        x.tinyasr_dealloc(p, pcm.byteLength);
        return drain();
      },
      finish: (): HeardWord[] => { x.tinyasr_file_finish(file); return drain(); },
      close: () => void x.tinyasr_file_free(file),
    };
  }
}
