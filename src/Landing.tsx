// The first page: choose a recording, and see what becomes of it. What is shown is drawn by the same code as the videos.
import { useEffect, useMemo, useRef, useState } from "react";
import { clipsOf, DEFAULT_PLAN, planStarts } from "./clipper.ts";
import { slide } from "./controls.tsx";
import { cuesOf, type Ayah } from "./cues.ts";
import { cornerAt, cueAt } from "./export-video.ts";
import { loadFonts } from "./fonts.ts";
import { composeFrame, DEFAULT_FRAMING, RATIOS, rulerFor, type Ratio, type Size } from "./frame.ts";
import { arabicFontOf, DEFAULT_LOOK, STYLES } from "./look.ts";
import type { Madinah, Quran } from "./quran.ts";
import { DEFAULTS } from "./shared.ts";
import { SURAHS } from "./surahs.ts";
import { ThemeButton } from "./theme.tsx";

interface Texts { quran: Quran | null; meanings: Map<string, string>; english: Map<string, string>; madinah: Madinah }
const REPO = "https://github.com/elqahtani/tartil-studio";
const SHOWN = ["Studio", "Film", "Mushaf", "Tegas"].map((n) => STYLES.find((s) => s.name === n)!);

/** Verses of a surah read at an even pace. */
function recite(q: Quran, surah: number, count: number, seconds: number): Ayah[] {
  const first = q.verses.findIndex((v) => v.surah === surah && v.ayah === 1);
  return Array.from({ length: count }, (_, i) => { const n = q.verses[first + i].count; return { id: `${surah}-${i}`, verse: first + i, start: i * seconds + 0.1, end: (i + 1) * seconds - 0.15, confidence: 1, fromWord: 0, toWord: n, times: Array(n).fill(null) }; });
}
/** A silent excerpt of a real recording, An-Naba' 6 to 10, with the times that Tartil found in it. */
const SAMPLE = { file: "demo/an-naba-6-10.mp4", size: [848, 480] as Size, surah: 78, from: 6, began: 37.5, length: 24.8, x: 60,
  verses: [[37.76, 42.32, [38.12, 38.6, 39.88, 40.68]], [43.02, 46.64, [43.4, 44.84]], [47.4, 51.42, [47.88, 49.64]], [52.22, 56.64, [52.76, 53.88, 55.16]], [57.44, 61.34, [57.88, 59, 59.8]]] as [number, number, number[]][] };
const sampleVerses = (q: Quran): Ayah[] => SAMPLE.verses.map(([start, end, words], i) => { const verse = q.verses.findIndex((v) => v.surah === SAMPLE.surah && v.ayah === SAMPLE.from + i), at = (t: number) => t - SAMPLE.began; return { id: `contoh-${i}`, verse, start: at(start), end: at(end), confidence: 1, fromWord: 0, toWord: q.verses[verse].count, times: words.map((w) => [at(w), at(w) + 0.3] as [number, number]) }; });

function Demo({ quran, meanings, english, madinah }: Texts) {
  const canvas = useRef<HTMLCanvasElement>(null), film = useRef<HTMLVideoElement>(null), [ratio, setRatio] = useState<Ratio>("16:9"), [style, setStyle] = useState(SHOWN[0]), [own, setOwn] = useState(false), [verse, setVerse] = useState(0), [ready, setReady] = useState("");
  const [W, H] = RATIOS.find((r) => r.id === ratio)!.size.map((s) => s / 2) as Size, look = useMemo(() => ({ ...DEFAULT_LOOK, ...style.look }), [style]);
  useEffect(() => { let on = true; void loadFonts(look, []).then(() => on && setReady(style.name)); return () => { on = false; }; }, [look, style]);
  const ayahs = useMemo(() => (quran ? sampleVerses(quran) : []), [quran]);
  const cues = useMemo(() => (quran ? cuesOf(quran, meanings, ayahs, { ...DEFAULTS, length: { ...DEFAULTS.length, ...style.length }, mark: look.numberStyle, english: style.english ? english : undefined, madinah: arabicFontOf(look).installedAs ? madinah : undefined, ruler: rulerFor(look, [W, H]), surahNames: SURAHS }) : []), [quran, meanings, english, madinah, ayahs, style, look, W, H, ready]);
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  // Some browsers start a silent film only when asked to, and not at all to save power: then its first picture stays.
  useEffect(() => { const v = film.current!; v.muted = true; if (still) v.currentTime = 1; else void v.play().catch(() => {}); }, [still]);
  useEffect(() => {
    let id = 0, last = -1;
    const draw = () => {
      id = requestAnimationFrame(draw);
      const c = canvas.current, v = film.current; if (!c || !v || c.getBoundingClientRect().bottom < 0) return;
      const t = v.currentTime || 1, now = Math.max(0, ayahs.findLastIndex((a) => a.start <= t));
      if (now !== last) { if (last >= 0 && !own) setRatio(RATIOS[now % RATIOS.length].id); last = now; setVerse(now); }
      composeFrame(c.getContext("2d")!, [W, H], v.readyState > 1 ? { size: SAMPLE.size, draw: (x, a, b, w, h) => x.drawImage(v, a, b, w, h) } : null, cueAt(cues, t), t, look, { ...DEFAULT_FRAMING, ratio, x: SAMPLE.x }, cornerAt(cues, t));
    };
    draw(); void loadFonts(look, cues); return () => cancelAnimationFrame(id);
  }, [cues, ayahs, look, ratio, W, H, own]);
  return <figure className="demo">
    <div className="show"><video ref={film} src={import.meta.env.BASE_URL + SAMPLE.file} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} /><canvas ref={canvas} width={W} height={H} role="img" aria-label="Contoh hasil: An-Naba' 6 sampai 10 dengan subtitle Arab dan terjemahan" style={{ aspectRatio: `${W}/${H}`, [W >= H && W / H > 1.3 ? "width" : "height"]: "100%" }} /></div>
    <div className="beat" aria-hidden="true">{SAMPLE.verses.map((_, i) => SAMPLE.from + i).map((n, i) => <span key={n} className={i === verse ? "on" : ""}>{n}</span>)}</div>
    <figcaption><div className="pair" role="group" aria-label="Ukuran contoh">{RATIOS.map((r) => <button key={r.id} aria-pressed={r.id === ratio} title={r.use} onClick={() => { setOwn(true); setRatio(r.id); }}>{r.id}</button>)}</div>
      <div className="pair" role="group" aria-label="Gaya contoh">{SHOWN.map((s) => <button key={s.name} aria-pressed={s === style} onClick={() => setStyle(s)}>{s.name}</button>)}</div></figcaption>
  </figure>;
}

function CutDemo({ quran }: { quran: Quran | null }) {
  const [size, setSize] = useState(5), ayahs = useMemo(() => (quran ? recite(quran, 55, 40, 6) : []), [quran]);
  const clips = useMemo(() => (quran && ayahs.length ? clipsOf(quran, ayahs, planStarts(quran, ayahs, { ...DEFAULT_PLAN, size }), 240, SURAHS) : []), [quran, ayahs, size]);
  return <div className="cutdemo">{slide("Ayat per video", size, 1, 20, setSize, (v) => `${v} ayat`)}
    <ol>{clips.map((c) => <li key={c.id} style={{ flexGrow: c.count }}><span aria-hidden="true">{c.ayahs.map((a) => <i key={a.id} />)}</span><b className="num">{c.range}</b></li>)}</ol>
    <p aria-live="polite">40 ayat Ar-Rahman menjadi <b>{clips.length} video</b></p></div>;
}

const FEATURES: [string, string[]][] = [
  ["Mengenali ayat", ["Surah dan ayat dicari otomatis dari suaranya", "Waktu mulai dan selesai tiap ayat langsung terisi", "Ayat yang diulang dan basmalah ikut dikenali", "Yang meragukan ditandai untuk diperiksa", "Koreksi lewat daftar ayat atau geser di timeline"]],
  ["Menulis subtitle", ["Teks mushaf Madinah atau ejaan sederhana", "Terjemahan Indonesia dan Inggris", "6 gaya siap pakai, 6 font Arab, 6 font Latin", "Sorot kata yang sedang dibaca", "Panjang per baris, ayat, kata, atau huruf"]],
  ["Mengatur ukuran", ["16:9, 9:16, 1:1, 4:5, atau ukuran asli", "Layar penuh, atau video utuh dengan latar blur", "Geser dan perbesar bagian yang terlihat", "Panduan area aman untuk Reels, Shorts, dan TikTok"]],
  ["Membuat thumbnail", ["Ambil gambar dari adegan mana pun", "Nama surah dan nomor ayat terisi sendiri", "Tambahkan nama qari atau channel", "Satu thumbnail untuk tiap potongan"]],
  ["Menyimpan", ["Video MP4 tanpa watermark, beberapa ukuran sekaligus", "Subtitle terpisah: SRT, VTT, dan ASS", "Rekaman suara saja juga bisa jadi video", "Hasil kerja tersimpan di browser untuk dilanjutkan"]],
];

export function Landing({ children, over, ...texts }: Texts & { children: React.ReactNode; over: boolean }) {
  return <>
    <header className="top"><span className="brand"><i className="dot" />Tartil Studio</span><nav><a href="#fitur">Fitur</a><a href="#privasi">Privasi</a><a href={REPO}>GitHub</a></nav><ThemeButton /></header>
    <section className="hero">
      <div className="lead"><h1>Bacaan jadi subtitle, ayat demi ayat.</h1><p>Buka rekaman murottal. Tartil mencari surah dan ayatnya, menaruh teks mushaf tepat saat dibaca, lalu memotongnya jadi video siap unggah.</p>
        <div className={`intake${over ? " over" : ""}`}>{children}</div>
        <p className="promise">Rekaman tidak diunggah. Semua diproses di browser ini.</p></div>
      <Demo {...texts} />
    </section>
    <section className="cutting-up"><div><h2>Satu rekaman panjang, banyak video pendek</h2><p>Tentukan berapa ayat per video. Potongannya selalu jatuh di jeda antarayat, dan batasnya bisa kamu geser sendiri.</p></div><CutDemo quran={texts.quran} /></section>
    <section id="fitur" className="features"><h2>Semua yang bisa dilakukan</h2><dl>{FEATURES.map(([name, list]) => <div key={name}><dt>{name}</dt><dd><ul>{list.map((x) => <li key={x}>{x}</li>)}</ul></dd></div>)}</dl></section>
    <section id="privasi" className="privacy"><h2>Rekamanmu tidak ke mana-mana</h2><div>
      <p>Pengenalan suara, pemotongan, dan pembuatan video berjalan di perangkatmu sendiri. Tidak ada server yang menerima rekaman, tidak ada akun, dan tidak ada pelacak.</p>
      <p>Yang diunduh hanya aplikasinya: mesin suara sekitar 34 MB, sekali saja, lalu disimpan di browser. Hasil kerja dan pengaturan juga hanya tersimpan di sini.</p>
      <p>Paling cocok di Chrome atau Edge terbaru. Kode sumbernya bisa diperiksa di <a href={REPO}>GitHub</a>.</p></div></section>
  </>;
}
