import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_LENGTH, type Ayah } from "./cues.ts";
import { Editor } from "./Editor.tsx";
import { DEFAULT_FRAMING } from "./frame.ts";
import type { FromWorker } from "./listen.worker.ts";
import { DEFAULT_LOOK } from "./look.ts";
import { readMadinah, readQuran, readTranslation, type Madinah, type Quran } from "./quran.ts";
import { DEFAULTS, clock, newId, type Settings } from "./shared.ts";
import { SURAHS } from "./surahs.ts";
import { ThemeButton } from "./theme.tsx";

interface Work { ayahs: Ayah[]; peaks: number[] }
const stored = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const keyOf = (f: File) => `tartil:${f.name}:${f.size}`;

export function App() {
  const [quran, setQuran] = useState<Quran | null>(null), [meanings, setMeanings] = useState(new Map<string, string>()), [english, setEnglish] = useState(new Map<string, string>()), [madinah, setMadinah] = useState<Madinah>(new Map());
  const [file, setFile] = useState<File | null>(null), [surah, setSurah] = useState(0), [fast, setFast] = useState(false), [over, setOver] = useState(false);
  const [open, setOpen] = useState(false), [status, setStatus] = useState<{ text: string; done: number } | null>(null), [error, setError] = useState("");
  const [ayahs, setAyahs] = useState<Ayah[]>([]), [past, setPast] = useState<Ayah[][]>([]), [future, setFuture] = useState<Ayah[][]>([]), [peaks, setPeaks] = useState<number[]>([]), [note, setNote] = useState("");
  const [settings, setSettings] = useState<Settings>(() => { const s = stored<Settings>("tartil:settings-3"); return s ? { ...DEFAULTS, ...s, look: { ...DEFAULT_LOOK, ...s.look }, length: { ...DEFAULT_LENGTH, ...s.length }, framing: { ...DEFAULT_FRAMING, ...s.framing } } : DEFAULTS; });
  const worker = useRef<Worker | null>(null), picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const base = import.meta.env.BASE_URL, text = (u: string) => fetch(base + u).then((r) => { if (!r.ok) throw new Error(u); return r.text(); });
    Promise.all([text("data/quran-simple.txt"), text("data/id-kemenag.csv"), text("data/en-saheeh.csv"), text("data/quran-madinah.txt")]).then(([q, t, e, m]) => { setQuran(readQuran(q)); setMeanings(readTranslation(t)); setEnglish(readTranslation(e)); setMadinah(readMadinah(m)); }, () => setError("Teks Al-Qur'an gagal dimuat. Muat ulang halaman."));
  }, []);
  useEffect(() => localStorage.setItem("tartil:settings-3", JSON.stringify(settings)), [settings]);
  useEffect(() => { if (file && open && !status && ayahs.length) try { localStorage.setItem(keyOf(file), JSON.stringify({ ayahs, peaks })); } catch { /* full: the work stays open */ } }, [file, open, status, ayahs, peaks]);

  const listen = useCallback((f: File) => {
    worker.current?.terminate(); setOpen(true); setError(""); setNote(""); setPast([]); setFuture([]); setAyahs([]); setPeaks([]); setStatus({ text: "Menyiapkan mesin suara", done: 0 });
    const w = (worker.current = new Worker(new URL("./listen.worker.ts", import.meta.url), { type: "module" }));
    const fail = (text: string) => { setStatus(null); setError(text); w.terminate(); };
    w.onerror = (e) => fail(e.message || "Mesin suara berhenti.");
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "status") setStatus(data);
      else if (data.type === "error") fail(data.text);
      else {
        setPeaks(data.peaks); setAyahs(data.segments.map((s) => ({ ...s, id: newId() })));
        if (data.final) { setStatus(null); w.terminate(); setNote(data.segments.length ? `Selesai dalam ${Math.round(data.took)} detik untuk ${clock(data.seconds)} rekaman.` : ""); if (!data.segments.length) setError("Tidak ada ayat yang dikenali. Coba pilih surahnya, atau tambahkan ayat sendiri."); }
      }
    };
    w.postMessage({ file: f, surah: surah || undefined, beam: fast ? 2 : 4, base: new URL(import.meta.env.BASE_URL, location.href).href });
  }, [surah, fast]);
  const stop = () => { worker.current?.terminate(); setStatus(null); setNote("Dihentikan. Ayat yang sudah dikenali tetap disimpan."); };
  const change = (next: Ayah[]) => { setPast((p) => [...p.slice(-99), ayahs]); setFuture([]); setAyahs([...next].sort((a, b) => a.start - b.start)); };
  const undo = () => { const last = past.at(-1); if (last) { setFuture([...future, ayahs]); setAyahs(last); setPast(past.slice(0, -1)); } };
  const redo = () => { const next = future.at(-1); if (next) { setPast([...past, ayahs]); setAyahs(next); setFuture(future.slice(0, -1)); } };
  const choose = (f?: File | null) => { if (f) { setFile(f); setError(""); } };
  const saved = useMemo(() => { const w = file ? stored<Work | Ayah[]>(keyOf(file)) : null; return Array.isArray(w) ? { ayahs: w, peaks: [] } : w; }, [file, open]);

  if (open && file && quran) return <Editor {...{ file, quran, meanings, english, madinah, ayahs, peaks, change, undo, redo, canUndo: past.length > 0 && !status, canRedo: future.length > 0 && !status, status, stop, error, note, settings, setSettings }} close={() => { worker.current?.terminate(); setStatus(null); setOpen(false); setError(""); }} again={() => listen(file)} />;
  return (
    <main className="start" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}>
      <header className="brand"><i className="dot" />Tartil<ThemeButton /></header>
      <section className="lead">
        <p className="sample" lang="ar" dir="rtl">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا <b>﴿٤﴾</b></p>
        <h1>Bacaan jadi subtitle, ayat demi ayat.</h1>
        <p>Buka rekaman murottal. Tartil mencari surah dan ayatnya, lalu menaruh teks mushaf tepat saat dibaca. Rekaman diproses di perangkat ini.</p>
      </section>
      <section className={`intake${over ? " over" : ""}`}>
        <input ref={picker} id="file" type="file" accept="audio/*,video/*,.mkv" hidden onChange={(e) => choose(e.target.files?.[0])} />
        <button className="file" onClick={() => picker.current?.click()}>{file ? <><strong>{file.name}</strong><span>{(file.size / 1e6).toFixed(1)} MB · ganti file</span></> : <><strong>Pilih video atau audio</strong><span>atau seret file ke halaman ini</span></>}</button>
        <label>Surah<select value={surah} onChange={(e) => setSurah(+e.target.value)}><option value={0}>Cari otomatis</option>{SURAHS.map((s, i) => <option key={s} value={i + 1}>{i + 1}. {s}</option>)}</select></label>
        <label>Pengenalan<select value={+fast} onChange={(e) => setFast(e.target.value === "1")}><option value={0}>Teliti</option><option value={1}>Cepat</option></select></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={!file || !quran} onClick={() => file && listen(file)}>Kenali ayat</button>
        {file && saved && saved.ayahs.length > 0 && <button className="plain" onClick={() => { setAyahs(saved.ayahs); setPeaks(saved.peaks); setPast([]); setFuture([]); setNote(""); setError(""); setOpen(true); }}>Lanjutkan hasil tersimpan ({saved.ayahs.length} ayat)</button>}
      </section>
      <footer>Teks Al-Qur'an: <a href="https://tanzil.net">Tanzil Project</a> dan <a href="https://qurancomplex.gov.sa">King Fahd Complex</a>. Terjemahan: Kementerian Agama RI, v1.0.1, dan Saheeh International, v1.1.2, dari <a href="https://quranenc.com">QuranEnc.com</a>. Pengenalan suara: <a href="https://github.com/dkaraush/tinyasr">TinyASR</a>.</footer>
    </main>
  );
}

