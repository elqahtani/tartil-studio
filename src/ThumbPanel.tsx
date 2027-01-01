import type { Clip } from "./clipper.ts";
import { check, pick, share, slide, tint } from "./controls.tsx";
import type { ThumbLook, ThumbText } from "./thumbnail.ts";

interface Props { clips: Clip[]; target: string; choose: (id: string) => void; text: ThumbText; edited: boolean; setText: (t: { title?: string; sub?: string } | null) => void; thumb: ThumbLook; setThumb: (t: Partial<ThumbLook>) => void; picture: boolean; busy: boolean; save: (all: boolean) => void }

export function ThumbPanel({ clips, target, choose, text, edited, setText, thumb, setThumb, picture, busy, save }: Props) {
  return <div className="sheet"><div className="group">
    <h2>Thumbnail</h2>
    <label>Untuk<select aria-label="Thumbnail untuk" value={target} onChange={(e) => choose(e.target.value)}><option value="semua">Seluruh rekaman</option>{clips.length > 1 && clips.map((c, i) => <option key={c.id} value={c.id}>Video {i + 1}: {c.surah} {c.range}</option>)}</select></label>
    {picture && <p className="hint">Geser timeline untuk memilih gambar.</p>}
  </div>
  <div className="group">
    <div className="headed"><h2>Teks</h2>{edited && <button className="plain" onClick={() => setText(null)}>Kembalikan</button>}</div>
    <label className="field">Judul<input aria-label="Judul" value={text.title} onChange={(e) => setText({ title: e.target.value })} /></label>
    <label className="field">Keterangan<input aria-label="Keterangan" value={text.sub} onChange={(e) => setText({ sub: e.target.value })} /></label>
    <label className="field">Nama qari atau channel<input aria-label="Nama qari atau channel" value={thumb.note} placeholder="Kosongkan bila tidak perlu" onChange={(e) => setThumb({ note: e.target.value })} /></label>
    {text.arabic && check("Nama surah dalam Arab", thumb.arabic, (arabic) => setThumb({ arabic }))}
  </div>
  <div className="group">
    <h2>Tampilan</h2>
    {pick("Susunan", thumb.layout, [["tengah", "Tengah"], ["kiri", "Kiri"], ["bawah", "Bawah"]], (layout) => setThumb({ layout }))}
    {slide("Ukuran teks", thumb.size, 0.6, 1.6, (size) => setThumb({ size }), share, 0.05)}
    {picture && slide("Gelapkan gambar", thumb.dark, 0, 1, (dark) => setThumb({ dark }), share, 0.05)}
    {tint("Warna judul", thumb.colour, (colour) => setThumb({ colour }))}{tint("Warna keterangan", thumb.accent, (accent) => setThumb({ accent }))}
    <p className="hint">Font mengikuti tab Arab dan Terjemahan.</p>
  </div>
  <div className="group"><button className="primary" disabled={busy} onClick={() => save(false)}>Simpan thumbnail</button>{clips.length > 1 && <button disabled={busy} onClick={() => save(true)}>Simpan {clips.length} thumbnail potongan</button>}</div></div>;
}
