import type { Clip, ClipPlan } from "./clipper.ts";
import { check, slide } from "./controls.tsx";
import type { Ratio } from "./frame.ts";

interface Props { clips: Clip[]; plan: ClipPlan; setPlan: (p: Partial<ClipPlan>) => void; manual: boolean; redo: () => void; off: string[]; setOff: (ids: string[]) => void; current?: string; play: (c: Clip) => void; move: (id: string, by: 1 | -1) => void; ratio: Ratio; busy: boolean; save: () => void }
const lasting = (s: number) => { const t = Math.round(s); return t < 60 ? `${t} detik` : `${Math.floor(t / 60)} menit${t % 60 ? ` ${t % 60} detik` : ""}`; };

export function ClipPanel({ clips, plan, setPlan, manual, redo, off, setOff, current, play, move, ratio, busy, save }: Props) {
  const on = clips.filter((c) => !off.includes(c.id)), verses = clips.reduce((n, c) => n + c.count, 0), surahs = new Set(clips.map((c) => c.index)).size > 1 || clips.some((c) => c.index < 0);
  return <div className="sheet"><div className="group">
    <h2>Potong otomatis</h2>
    {slide("Ayat per video", plan.size, 1, 20, (size) => setPlan({ size }), (v) => `${v} ayat`)}
    {(surahs || !plan.bySurah) && check("Surah baru, video baru", plan.bySurah, (bySurah) => setPlan({ bySurah }))}
    {check("Gabungkan sisa ke video terakhir", plan.joinRest, (joinRest) => setPlan({ joinRest }))}
    <p className="hint clipcount">{verses} ayat menjadi {clips.length} video</p>
  </div>
  <div className="group">
    <div className="headed"><h2>Hasil potongan</h2>{manual && <button className="plain" onClick={redo}>Susun ulang</button>}</div>
    <ol className="clips">{clips.map((c, i) => <li key={c.id} className={c.id === current ? "on" : ""}>
      <input type="checkbox" aria-label={`Simpan video ${i + 1}`} disabled={busy} checked={!off.includes(c.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== c.id) : [...off, c.id])} />
      <button className="clip" onClick={() => play(c)} title="Putar potongan ini"><b>{c.surah} {c.range}</b><small className="num">{c.count} ayat, {lasting(c.end - c.start)}</small></button>
      <span className="step"><button aria-label={`Kurangi satu ayat dari video ${i + 1}`} title="Ayat terakhir pindah ke video berikutnya" disabled={busy || c.count < 2} onClick={() => move(c.id, -1)}>−</button><button aria-label={`Tambah satu ayat ke video ${i + 1}`} title="Ambil satu ayat dari video berikutnya" disabled={busy || i === clips.length - 1} onClick={() => move(c.id, 1)}>+</button></span>
    </li>)}</ol>
  </div>
  <div className="group">
    {check("Sertakan thumbnail tiap video", plan.thumbs, (thumbs) => setPlan({ thumbs }))}
    <button className="primary" disabled={!on.length || busy} onClick={save}>Simpan {on.length} video {ratio === "asli" ? "" : ratio}</button>
    <p className="hint">Ukuran mengikuti pilihan di bawah pratinjau. Izinkan unduhan banyak file bila browser bertanya.</p>
  </div></div>;
}
