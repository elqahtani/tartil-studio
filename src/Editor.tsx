import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clipsOf, cuesIn, fileNameOf, moveEnd, planStarts, type Clip, type ClipPlan } from "./clipper.ts";
import { ClipPanel } from "./ClipPanel.tsx";
import { check, pick, share, slide, tint } from "./controls.tsx";
import { ayahMark, cuesOf, type Ayah } from "./cues.ts";
import { cornerAt, cueAt, exportVideo } from "./export-video.ts";
import { toAss, toSrt, toVtt } from "./formats.ts";
import { loadFonts } from "./fonts.ts";
import { autoY, composeFrame, rulerFor, isUpright, RATIOS, SAFE, sizeOf, type Framing, type Ratio, type Size } from "./frame.ts";
import { ARABIC_FONTS, arabicFontOf, LATIN_FONTS, STYLES, translucent, type Look } from "./look.ts";
import type { Madinah, Quran } from "./quran.ts";
import { clock, DEFAULTS, download, newId, parseClock, type Settings } from "./shared.ts";
import { SURAHS } from "./surahs.ts";
import { arabicName, drawThumbnail, loadThumbFonts, thumbnailFile, type ThumbLook, type ThumbText } from "./thumbnail.ts";
import { ThumbPanel } from "./ThumbPanel.tsx";
import { ThemeButton } from "./theme.tsx";
import { Timeline } from "./Timeline.tsx";

interface Props { file: File; quran: Quran; meanings: Map<string, string>; english: Map<string, string>; madinah: Madinah; ayahs: Ayah[]; peaks: number[]; change: (a: Ayah[]) => void; undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; status: { text: string; done: number } | null; stop: () => void; error: string; note: string; settings: Settings; setSettings: (s: Settings) => void; close: () => void; again: () => void }
type Panel = "ayat" | "ukuran" | "atur";
const TABS = [["gaya", "Gaya"], ["arab", "Arab"], ["arti", "Terjemahan"], ["tata", "Tata letak"]] as const;
const MODES = [["subtitle", "Subtitle"], ["potong", "Potong"], ["thumbnail", "Thumbnail"]] as const;
type Mode = (typeof MODES)[number][0] | "ekspor";
/** What was decided about the videos and pictures of a recording; kept with it. */
interface Cutting { /** null: as planned */ starts: string[] | null; off: string[]; thumbs: Record<string, { time?: number; title?: string; sub?: string }> }
const UNCUT: Cutting = { starts: null, off: [], thumbs: {} };
const Icon = ({ d }: { d: string }) => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

export function Editor({ file, quran, meanings, english, madinah, ayahs, peaks, change, undo, redo, canUndo, canRedo, status, stop, error, note, settings, setSettings, close, again }: Props) {
  const url = useMemo(() => URL.createObjectURL(file), [file]); useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const media = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [time, setTime] = useState(0), [length, setLength] = useState(0), [playing, setPlaying] = useState(false), [source, setSource] = useState<Size | null>(null), [zoom, setZoom] = useState(0);
  const [panel, setPanel] = useState<Panel>("ukuran"), [mode, setMode] = useState<Mode>("subtitle"), [tab, setTab] = useState<(typeof TABS)[number][0]>("gaya"), [picked, setPicked] = useState<string>();
  const [job, setJob] = useState<{ p: number; text: string; stop: AbortController } | null>(null), [failed, setFailed] = useState(""), [chosen, setChosen] = useState<Ratio[] | null>(null);
  const { look, framing, length: long, plan, thumb } = settings, store = `tartil-potong:${file.name}:${file.size}`;
  const [cutting, setCutting] = useState<Cutting>(() => { try { return { ...UNCUT, ...JSON.parse(localStorage.getItem(store) ?? "{}") }; } catch { return UNCUT; } }), [target, setTarget] = useState("semua");
  useEffect(() => { try { localStorage.setItem(store, JSON.stringify(cutting)); } catch { /* full: kept while this is open */ } }, [store, cutting]);
  const setLook = (l: Partial<Look>) => setSettings({ ...settings, look: { ...look, ...l } }), setFraming = (f: Partial<Framing>) => setSettings({ ...settings, framing: { ...framing, ...f } });
  const setLong = (l: Partial<Settings["length"]>) => setSettings({ ...settings, length: { ...long, ...l } });
  const ratio: Ratio = framing.ratio === "asli" && !source ? "16:9" : framing.ratio, [W, H] = sizeOf(ratio, source);
  // Widths are only right once the fonts are there.
  const wanted = `${look.arabicFont}|${look.meaningFont}|${look.meaningBold}`, [ready, setReady] = useState("");
  useEffect(() => { let on = true; void loadFonts(look, []).then(() => on && setReady(wanted)); return () => { on = false; }; }, [wanted]);
  const cuesFor = useCallback((size: Size) => cuesOf(quran, meanings, ayahs, { ...settings, mark: look.numberStyle, english: settings.english ? english : undefined, madinah: arabicFontOf(look).installedAs ? madinah : undefined, ruler: rulerFor(look, size), surahNames: SURAHS }), [quran, meanings, english, madinah, ayahs, settings, ready]);
  const cues = useMemo(() => cuesFor([W, H]), [cuesFor, W, H]);
  const choices: { id: Ratio; size: Size; use: string }[] = source ? [{ id: "asli", size: sizeOf("asli", source), use: "Seperti rekaman" }, ...RATIOS] : RATIOS;
  const saving = chosen ?? [ratio];

  // Cuts made by hand hold as long as their verses are there.
  const starts = useMemo(() => { const own = cutting.starts?.filter((id) => ayahs.some((a) => a.id === id)) ?? []; return own.length ? [...new Set([ayahs[0].id, ...own])] : planStarts(quran, ayahs, plan); }, [cutting.starts, ayahs, quran, plan]);
  const clips = useMemo(() => clipsOf(quran, ayahs, starts, length, SURAHS), [quran, ayahs, starts, length]);
  const whole = useMemo(() => clipsOf(quran, ayahs, [], length, SURAHS)[0] as Clip | undefined, [quran, ayahs, length]);
  const aim = clips.find((c) => c.id === target) ? target : "semua";
  const thumbOf = (id: string): { time: number; text: ThumbText } => {
    const c = clips.find((x) => x.id === id) ?? whole, own = cutting.thumbs[id];
    return { time: own?.time ?? (c ? c.start + (c.end - c.start) * 0.4 : 0), text: { arabic: arabicName(c?.index ?? -1), title: own?.title ?? c?.surah ?? name, sub: own?.sub ?? (c ? (c.range === "Basmalah" ? c.range : `Ayat ${c.range}`) : "") } };
  };
  const setThumbOf = (id: string, t: Cutting["thumbs"][string] | null) => setCutting((c) => ({ ...c, thumbs: { ...c.thumbs, [id]: t ? { ...c.thumbs[id], ...t } : { time: c.thumbs[id]?.time } } }));
  const name = file.name.replace(/\.[^.]+$/, ""), shownThumb = mode === "thumbnail" ? thumbOf(aim).text : null, thumbKey = shownThumb && JSON.stringify(shownThumb);

  const paint = useCallback(() => {
    const c = canvas.current, m = media.current; if (!c || !m) return;
    const picture = source && m.readyState > 1 ? { size: source, draw: (x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number) => x.drawImage(m, a, b, w, h) } : null;
    if (thumbKey) drawThumbnail(c.getContext("2d")!, [W, H], picture, JSON.parse(thumbKey), thumb, look, { ...framing, ratio });
    else composeFrame(c.getContext("2d")!, [W, H], picture, cueAt(cues, m.currentTime), m.currentTime, look, { ...framing, ratio }, cornerAt(cues, m.currentTime));
  }, [cues, look, framing, ratio, source, W, H, thumbKey, thumb]);
  useEffect(() => { paint(); void (thumbKey ? loadThumbFonts(look, thumbKey + thumb.note) : loadFonts(look, cues)).then(paint); }, [paint, look, cues, thumbKey, thumb]);
  const stopAt = useRef<number | null>(null);
  useEffect(() => { if (!playing) return; let id = 0; const tick = () => { const m = media.current; if (m && stopAt.current !== null && m.currentTime >= stopAt.current) { stopAt.current = null; m.pause(); } paint(); setTime(m?.currentTime ?? 0); id = requestAnimationFrame(tick); }; tick(); return () => cancelAnimationFrame(id); }, [playing, paint]);
  const go = (t: number) => { const m = media.current; stopAt.current = null; if (m) { m.currentTime = Math.max(0, Math.min(t, length || t)); setTime(m.currentTime); } };
  // While a thumbnail is made, where the recording stands is the picture that it gets.
  const seek = (t: number) => { go(t); if (mode === "thumbnail") setThumbOf(aim, { time: media.current!.currentTime }); };
  const playClip = (c: Clip) => { go(c.start); stopAt.current = c.end; void media.current?.play(); };
  const open = (m: Mode) => { setMode(m); if (m === "thumbnail") { media.current?.pause(); go(thumbOf(aim).time); } };
  const toggle = () => { const m = media.current; stopAt.current = null; if (m) m.paused ? void m.play() : m.pause(); };

  // A click plays; a drag moves the picture within its frame.
  const grab = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), from = [e.clientX, e.clientY], { x, y } = framing; let moved = false;
    const scale = source ? Math.max(W / source[0], H / source[1]) * framing.zoom * (box.width / W) : 0;
    const spare = source ? [source[0] * scale - box.width, source[1] * scale - box.height] : [0, 0];
    const to = (at: number, pulled: number, room: number) => (room > 1 ? Math.max(0, Math.min(100, at - (pulled / room) * 100)) : at);
    const drag = (m: PointerEvent) => { const d = [m.clientX - from[0], m.clientY - from[1]]; moved ||= Math.hypot(d[0], d[1]) > 5; if (moved && source && framing.fit === "penuh") setFraming({ x: to(x, d[0], spare[0]), y: to(y, d[1], spare[1]) }); };
    const end = () => { removeEventListener("pointermove", drag); removeEventListener("pointerup", up); removeEventListener("pointercancel", end); };
    const up = () => { end(); if (!moved) toggle(); };
    addEventListener("pointermove", drag); addEventListener("pointerup", up); addEventListener("pointercancel", end);
  };

  const active = ayahs.findLast((a) => a.start <= time && time < a.end)?.id;
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const t = e.target as HTMLElement; if (t.closest("input:not([type=range],[type=checkbox]),select,textarea")) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? canRedo && redo() : canUndo && undo(); }
    else if (e.key === " " && !t.closest("button,input")) { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (t.closest("input")) return; e.preventDefault(); seek(time + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 5 : 1)); }
  };
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current(e); addEventListener("keydown", on); return () => removeEventListener("keydown", on); }, []);

  const work = async (what: string, steps: { text: string; make: (abort: AbortSignal, show: (p: number) => void) => Promise<[Blob, string]> }[]) => {
    setFailed(""); media.current?.pause();
    const abort = new AbortController();
    try {
      for (const { text, make } of steps) { abort.signal.throwIfAborted(); const show = (p: number) => setJob({ p, text, stop: abort }); show(0); download(...(await make(abort.signal, show))); }
    } catch (e) { if (!abort.signal.aborted) setFailed(`${what} gagal dibuat: ${e instanceof Error ? e.message : e}`); }
    setJob(null);
  };
  const saveVideos = () => { const list = choices.filter((c) => saving.includes(c.id)); return work("Video", list.map((c, i) => ({
    text: list.length > 1 ? `Membuat video ${c.id} (${i + 1} dari ${list.length})` : "Membuat video",
    make: async (signal, onProgress) => [await exportVideo({ file, cues: cuesFor(c.size), look, framing: { ...framing, ratio: c.id }, signal, onProgress }), `${name}-${c.id.replace(":", "x")}.mp4`],
  }))); };
  const shape = ratio.replace(":", "x"), labelOf = (c: Clip) => fileNameOf(name, String(clips.indexOf(c) + 1).padStart(2, "0"), c.surah, c.range, shape);
  const pictureOf = async (id: string): Promise<[Blob, string]> => { const c = clips.find((x) => x.id === id); return [await thumbnailFile({ file, ...thumbOf(id), thumb, look, framing: { ...framing, ratio } }), `${c ? labelOf(c) : fileNameOf(name, shape)}-thumbnail.jpg`]; };
  const saveClips = () => { const list = clips.filter((c) => !cutting.off.includes(c.id)); return work("Video", list.flatMap((c, i) => {
    const text = `Membuat video ${i + 1} dari ${list.length}: ${c.surah} ${c.range}`;
    return [{ text, make: async (signal: AbortSignal, onProgress: (p: number) => void): Promise<[Blob, string]> => [await exportVideo({ file, cues: cuesIn(cues, c), look, framing: { ...framing, ratio }, signal, onProgress, part: { start: c.start, end: c.end } }), `${labelOf(c)}.mp4`] }, ...(plan.thumbs ? [{ text, make: () => pictureOf(c.id) }] : [])];
  })); };
  const saveThumbs = (all: boolean) => work("Thumbnail", (all ? clips.map((c) => c.id) : [aim]).map((id, i, l) => ({ text: l.length > 1 ? `Membuat thumbnail ${i + 1} dari ${l.length}` : "Membuat thumbnail", make: () => pictureOf(id) })));
  const add = () => { const before = ayahs.findLast((a) => a.start <= time), verse = Math.min(quran.verses.length - 1, before ? before.verse + 1 : 0), n = quran.verses[verse].count, id = newId(); setPicked(id); change([...ayahs, { id, verse, start: time, end: Math.min(length || time + 5, time + 5), confidence: 1, fromWord: 0, toWord: n, times: Array(n).fill(null) }]); };
  const busy = !!status || !!job, sides = { left: `${SAFE.left * 100}%`, right: `${SAFE.right * 100}%`, top: `${SAFE.top * 100}%`, bottom: `${SAFE.bottom * 100}%` };
  const percent = (v: number) => `${v}%`, number = (v: number) => v.toLocaleString("id"), average = cues.length ? cues.reduce((n, c) => n + c.end - c.start, 0) / cues.length : 0, y = look.place ?? autoY(!!source), current = choices.find((c) => c.id === ratio)!;
  const safe = isUpright([W, H]);

  const panels: Record<typeof tab, React.ReactNode> = {
    gaya: <>
      <div className="group styles">{STYLES.map(({ name, look: l, length, english: en }) => <button key={name} aria-pressed={Object.entries(l).every(([k, v]) => look[k as keyof Look] === v)} onClick={() => setSettings({ ...settings, look: { ...look, ...l }, length: { ...long, ...length }, english: en ?? settings.english })}>
        <span className="mini" style={{ backgroundImage: l.darkening > 0.5 ? `linear-gradient(transparent 25%, ${l.darkeningColour})` : undefined }}><span style={{ background: l.backing === "panel" ? translucent(l.panelColour, l.panelOpacity) : undefined, textShadow: l.backing === "outline" ? `0 0 ${1 + l.outlineWidth * 8}px #000a, 0 1px 3px #0009` : undefined }}>
          <span lang="ar" dir="rtl" style={{ fontFamily: `"${l.arabicFont}"`, color: l.arabicColour }}>قُلْ <span style={{ color: l.wordColoured ? l.wordColour : undefined }}>هُوَ</span> اللَّهُ</span><span style={{ fontFamily: `"${l.meaningFont}"`, fontWeight: l.meaningBold ? 700 : 400, color: l.meaningColour }}>Dialah Allah</span></span></span>{name}</button>)}</div>
      <div className="group">
        <h2>Latar teks</h2>
        {pick("Latar teks", look.backing, [["outline", "Garis"], ["panel", "Kotak"], ["none", "Polos"]], (backing) => setLook({ backing }))}
        {look.backing === "outline" && <>{slide("Garis tepi", look.outlineWidth, 0, 1, (outlineWidth) => setLook({ outlineWidth }), share, 0.02)}{look.outlineWidth > 0 && tint("Warna garis", look.outlineColour, (outlineColour) => setLook({ outlineColour }))}{slide("Bayangan", look.shadow, 0, 1, (shadow) => setLook({ shadow }), share, 0.05)}</>}
        {look.backing === "panel" && <>{tint("Warna kotak", look.panelColour, (panelColour) => setLook({ panelColour }))}{slide("Kepekatan", look.panelOpacity, 0.1, 1, (panelOpacity) => setLook({ panelOpacity }), share, 0.05)}{slide("Lengkung sudut", look.panelRoundness, 0, 6, (panelRoundness) => setLook({ panelRoundness }), number, 0.25)}</>}
        {source && slide("Gelapkan tepi video", look.darkening, 0, 1, (darkening) => setLook({ darkening }), share, 0.05)}{source && look.darkening > 0 && tint("Warna gelap", look.darkeningColour, (darkeningColour) => setLook({ darkeningColour }))}
      </div>
      <button className="plain" onClick={() => setSettings({ ...DEFAULTS, framing, plan, thumb })}>Kembalikan semua ke awal</button></>,
    arab: <>
      <div className="group">
        <h2>Font</h2>
        <div className="fonts" role="group" aria-label="Font Arab">{ARABIC_FONTS.map((f) => <button key={f.name} aria-pressed={f.name === look.arabicFont} onClick={() => setLook({ arabicFont: f.name })}><span>{f.name}</span><span lang="ar" dir="rtl" style={{ fontFamily: `"${f.name}"`, fontSize: `${1.35 * f.scale}rem` }}>{f.installedAs ? "بِسۡمِ ٱللَّهِ" : "بِسْمِ اللَّهِ"}</span></button>)}</div>
        {slide("Ukuran", look.arabicSize, 4, 13, (arabicSize) => setLook({ arabicSize }), number, 0.25)}
        {tint("Warna", look.arabicColour, (arabicColour) => setLook({ arabicColour }))}
      </div>
      <div className="group">
        <h2>Nomor ayat</h2>
        {check("Tampilkan di akhir ayat", settings.number, (n) => setSettings({ ...settings, number: n }))}
        {settings.number && pick("Bentuk nomor ayat", look.numberStyle, [["circle", "Lingkaran"], ["brackets", "Kurung"]], (numberStyle) => setLook({ numberStyle }))}
      </div>
      <div className="group">
        <h2>Kata yang dibaca</h2>
        {check("Sorot dengan warna", look.wordColoured, (wordColoured) => setLook({ wordColoured }))}
        {look.wordColoured && tint("Warna sorot", look.wordColour, (wordColour) => setLook({ wordColour }))}
      </div></>,
    arti: <>
      <div className="group">
        {check("Terjemahan Indonesia", settings.meaning, (meaning) => setSettings({ ...settings, meaning }))}
        {check("Terjemahan Inggris", settings.english, (en) => setSettings({ ...settings, english: en }))}
        {check("Nama surah dan ayat", settings.reference, (reference) => setSettings({ ...settings, reference }))}
        {settings.reference && pick("Letak nama surah", look.namePlace, [["below", "Di bawah teks"], ["corner", "Pojok atas"]], (namePlace) => setLook({ namePlace }))}
      </div>
      {(settings.meaning || settings.english || settings.reference) && <div className="group">
        <h2>Font</h2>
        <div className="fonts two" role="group" aria-label="Font terjemahan">{LATIN_FONTS.map((f) => <button key={f} aria-pressed={f === look.meaningFont} onClick={() => setLook({ meaningFont: f })} style={{ fontFamily: `"${f}"` }}>{f.replace("Plus ", "").replace(" Sans", "")}</button>)}</div>
        {slide("Ukuran", look.meaningSize, 2, 6, (meaningSize) => setLook({ meaningSize }), number, 0.1)}
        {check("Tebal", look.meaningBold, (meaningBold) => setLook({ meaningBold }))}{check("Huruf besar", look.meaningCapitals, (meaningCapitals) => setLook({ meaningCapitals }))}
        {tint("Warna terjemahan", look.meaningColour, (meaningColour) => setLook({ meaningColour }))}{settings.english && <>{slide("Ukuran Inggris", look.secondSize, 1.5, 5, (secondSize) => setLook({ secondSize }), number, 0.1)}{tint("Warna Inggris", look.secondColour, (secondColour) => setLook({ secondColour }))}</>}{tint("Warna nama surah", look.nameColour, (nameColour) => setLook({ nameColour }))}
      </div>}</>,
    tata: <>
      <div className="group">
        <h2>Panjang subtitle</h2>
        {pick("Batas panjang", long.by, [["baris", "1 baris"], ["ayat", "Ayat"], ["kata", "Kata"], ["huruf", "Huruf"]], (by) => setLong({ by }))}
        {long.by === "kata" && slide("Paling banyak", long.words, 1, 30, (words) => setLong({ words }), (v) => `${v} kata`)}
        {long.by === "huruf" && slide("Paling banyak", long.letters, 10, 120, (letters) => setLong({ letters }), (v) => `${v} huruf Arab`)}
        {long.by !== "ayat" && slide("Tampil paling singkat", long.minSeconds, 0.5, 5, (minSeconds) => setLong({ minSeconds }), (v) => `${number(v)} detik`, 0.1)}
        <p className="hint count">{cues.length} subtitle, rata-rata {average.toLocaleString("id", { maximumFractionDigits: 1 })} detik</p>
      </div>
      <div className="group">
        <h2>Posisi teks</h2>
        {pick("Posisi", ({ 0: "atas", 50: "tengah", 100: "bawah" } as Record<number, string>)[y] ?? "", [["atas", "Atas"], ["tengah", "Tengah"], ["bawah", "Bawah"]], (k) => setLook({ place: k === "atas" ? 0 : k === "tengah" ? 50 : 100 }))}
        {slide("Atas ke bawah", y, 0, 100, (v) => setLook({ place: v }), percent)}
        {slide("Lebar baris", look.width, 40, 100, (width) => setLook({ width }), percent)}
        {safe && check("Tampilkan area aman", settings.safe, (v) => setSettings({ ...settings, safe: v }))}
      </div>
      <div className="group framing">
        <h2>{source ? "Video dalam bingkai" : "Latar"}</h2>
        {source && pick("Cara video mengisi bingkai", framing.fit, [["penuh", "Layar penuh"], ["pas", "Video utuh"]], (fit) => setFraming({ fit }))}
        {source && framing.fit === "penuh" && <><p className="hint">Geser video di pratinjau untuk memilih bagian yang terlihat.</p>{slide("Perbesar", framing.zoom, 1, 3, (zoom) => setFraming({ zoom }), (v) => `${number(v)}×`, 0.05)}{slide("Kiri ke kanan", framing.x, 0, 100, (x) => setFraming({ x }), (v) => percent(Math.round(v)))}{slide("Atas ke bawah", framing.y, 0, 100, (v) => setFraming({ y: v }), (v) => percent(Math.round(v)))}<button onClick={() => setFraming({ x: 50, y: 50, zoom: 1 })}>Kembali ke tengah</button></>}
        {source && framing.fit === "pas" && check("Blur di bagian kosong", framing.blur, (blur) => setFraming({ blur }))}
        {(!source || (framing.fit === "pas" && !framing.blur)) && tint("Warna latar", look.background, (background) => setLook({ background }))}
      </div></>,
  };

  return (
    <div className="work" data-panel={mode === "subtitle" ? panel : "atur"}>
      <header className="bar">
        <button className="brand plain" onClick={close} title="Kembali ke awal"><i className="dot" /><span>Tartil</span></button>
        <h1 title={file.name}>{file.name}</h1>
        <div className="modes pair" role="group" aria-label="Yang dibuat">{MODES.map(([k, t]) => <button key={k} aria-pressed={k === mode} disabled={k !== "subtitle" && (!cues.length || !!status)} onClick={() => open(k)}>{t}</button>)}</div>
        <button className="plain icon" aria-label="Urungkan" title="Urungkan (⌘Z)" onClick={undo} disabled={!canUndo}><Icon d="M6.5 3.5 3 7l3.5 3.5M3.5 7h7a4 4 0 0 1 0 8H8" /></button>
        <button className="plain icon" aria-label="Ulangi" title="Ulangi (⇧⌘Z)" onClick={redo} disabled={!canRedo}><Icon d="M11.5 3.5 15 7l-3.5 3.5M14.5 7h-7a4 4 0 0 0 0 8H10" /></button>
        <ThemeButton />
        <button className="plain again" onClick={again} disabled={busy}>Kenali ulang</button>
        <button className="primary" aria-pressed={mode === "ekspor"} disabled={!cues.length || !!status} onClick={() => open(mode === "ekspor" ? "subtitle" : "ekspor")}>{mode === "ekspor" ? "Tutup ekspor" : "Ekspor"}</button>
      </header>
      {(status || job) && <div className="progress" role="status"><span>{job ? job.text : status!.text}</span><progress value={job ? job.p : status!.done} /><span className="num">{Math.round((job ? job.p : status!.done) * 100)}%</span><button onClick={job ? () => job.stop.abort() : stop}>{job ? "Batal" : "Hentikan"}</button></div>}
      {(error || failed) && <p className="error" role="alert">{failed || error}</p>}
      <div className="middle">
        <section className="verses" aria-label="Daftar ayat">
          <ol className="list">{ayahs.map((a) => <Row key={a.id} {...{ a, quran, time }} on={a.id === active} open={a.id === picked} setOpen={(o) => setPicked(o ? a.id : undefined)} locked={busy} seek={seek} set={(n) => change(ayahs.map((x) => (x.id === a.id ? n : x)))} remove={() => change(ayahs.filter((x) => x.id !== a.id))} />)}</ol>
          {!busy && <button className="add" onClick={add}>Tambah ayat di {clock(time)}</button>}
        </section>
        <section className="stage" aria-label="Pratinjau">
          <div className="screen"><div className="frame" style={{ aspectRatio: `${W}/${H}`, width: `min(100cqw, ${(100 * W) / H}cqh)` }}>
            <video ref={media} src={url} playsInline onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); paint(); if (mode === "thumbnail" && playing) setThumbOf(aim, { time: media.current!.currentTime }); }} onSeeked={() => { paint(); setTime(media.current!.currentTime); }} onLoadedData={paint}
              onLoadedMetadata={(e) => { const v = e.currentTarget; setLength(v.duration); setSource(v.videoWidth ? [v.videoWidth, v.videoHeight] : null); }} />
            <canvas ref={canvas} width={W} height={H} className={source && framing.fit === "penuh" ? "movable" : ""} onPointerDown={grab} />
            {settings.safe && safe && mode !== "thumbnail" && <div className="safe" style={sides} />}
          </div></div>
          <div className="shape"><div className="ratios" role="group" aria-label="Ukuran video">{choices.map((c) => <button key={c.id} title={c.use} aria-pressed={c.id === ratio} onClick={() => setFraming({ ratio: c.id })}>
            <i aria-hidden="true" style={{ aspectRatio: `${c.size[0]}/${c.size[1]}`, [c.size[0] >= c.size[1] ? "width" : "height"]: "1rem" }} />{c.id === "asli" ? "Asli" : c.id}</button>)}</div>
            <p className="hint num">{current.use}, {W}×{H}</p></div>
        </section>
        <section className="settings" aria-label="Pengaturan">
          {mode === "potong" ? <ClipPanel {...{ clips, plan, ratio, busy }} setPlan={(p: Partial<ClipPlan>) => { setSettings({ ...settings, plan: { ...plan, ...p } }); if (!("thumbs" in p)) setCutting({ ...cutting, starts: null, off: [] }); }} manual={!!cutting.starts} redo={() => setCutting({ ...cutting, starts: null })} off={cutting.off} setOff={(off) => setCutting({ ...cutting, off })} current={clips.find((c) => c.start <= time && time < c.end)?.id} play={playClip} move={(id, by) => setCutting({ ...cutting, starts: moveEnd(quran, ayahs, starts, id, by) })} save={saveClips} />
          : mode === "thumbnail" ? <ThumbPanel {...{ clips, thumb, busy }} target={aim} choose={(id) => { setTarget(id); go(thumbOf(id).time); }} text={thumbOf(aim).text} edited={cutting.thumbs[aim]?.title !== undefined || cutting.thumbs[aim]?.sub !== undefined} setText={(t) => setThumbOf(aim, t)} setThumb={(t: Partial<ThumbLook>) => setSettings({ ...settings, thumb: { ...thumb, ...t } })} picture={!!source} save={saveThumbs} />
          : mode === "ekspor" ? <div className="sheet"><div className="group">
            <h2>Simpan video</h2><p className="hint">Centang satu atau beberapa ukuran.</p>
            {choices.map((c) => <label key={c.id} className="size"><input type="checkbox" disabled={!!job} checked={saving.includes(c.id)} onChange={(e) => setChosen(e.target.checked ? [...saving, c.id] : saving.filter((x) => x !== c.id))} /><span>{c.id === "asli" ? "Asli" : c.id}<small>{c.use}</small></span><small className="num">{c.size[0]}×{c.size[1]}</small></label>)}
            <button className="primary" disabled={!saving.length || busy} onClick={saveVideos}>Simpan {saving.length} video</button></div>
            <div className="group"><h2>Simpan subtitle saja</h2><div className="row"><button onClick={() => download(toSrt(cues), `${name}.srt`)}>SRT</button><button onClick={() => download(toVtt(cues), `${name}.vtt`)}>VTT</button><button onClick={() => download(toAss(cues, look, W, H, !!source), `${name}.ass`)}>ASS</button></div></div>
          </div> : <>
            <div className="sections" role="group" aria-label="Bagian pengaturan">{TABS.map(([k, t]) => <button key={k} aria-pressed={k === tab} onClick={() => setTab(k)}>{t}</button>)}</div>
            <div className="sheet" key={tab}>{panels[tab]}</div></>}
        </section>
      </div>
      <section className="timeline" aria-label="Timeline">
        <div className="transport"><button className="play" onClick={toggle} aria-label={playing ? "Jeda" : "Putar"}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><path d={playing ? "M2 1h3.5v12H2zM8.5 1H12v12H8.5z" : "M3 1 13 7 3 13Z"} fill="currentColor" /></svg></button><span className="num"><b>{clock(time)}</b> / {clock(length)}</span><span className="note">{note}</span><label>Zoom<input type="range" min="0" max="1" step=".01" value={zoom} style={{ "--at": `${zoom * 100}%` } as React.CSSProperties} onChange={(e) => setZoom(+e.target.value)} /></label></div>
        <Timeline {...{ ayahs, quran, peaks, length, time, zoom, playing, seek }} locked={busy} {...{ active, picked }} cuts={mode === "potong" ? clips.map((c) => ({ id: c.id, start: c.start, end: c.end, on: !cutting.off.includes(c.id), now: c.start <= time && time < c.end })) : undefined} select={setPicked} move={(id, start, end) => change(ayahs.map((a) => (a.id === id ? { ...a, start, end } : a)))} />
      </section>
      <nav className="tabs" aria-label="Panel">{([["ayat", "Ayat"], ["ukuran", "Ukuran"], ["atur", "Pengaturan"]] as const).map(([k, t]) => <button key={k} aria-pressed={mode === "subtitle" && panel === k} onClick={() => { setMode("subtitle"); setPanel(k); }}>{t}</button>)}{MODES.slice(1).map(([k, t]) => <button key={k} aria-pressed={k === mode} disabled={!cues.length || !!status} onClick={() => open(k)}>{t}</button>)}</nav>
    </div>
  );
}

function Row({ a, quran, on, open, setOpen, locked, time, seek, set, remove }: { a: Ayah; quran: Quran; on: boolean; open: boolean; setOpen: (o: boolean) => void; locked: boolean; time: number; seek: (t: number) => void; set: (a: Ayah) => void; remove: () => void }) {
  const v = quran.verses[a.verse], ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (on || open) ref.current?.scrollIntoView({ block: "nearest" }); }, [on, open]);
  const inSurah = useMemo(() => (open ? quran.verses.map((x, i) => [x, i] as const).filter(([x]) => x.surah === v.surah) : []), [quran, v.surah, open]);
  const pick = (verse: number) => { const n = quran.verses[verse].count; set({ ...a, verse, fromWord: 0, toWord: n, confidence: 1, times: Array(n).fill(null) }); };
  const move = (start: number, end: number) => { if (end > start + 0.1) set({ ...a, start, end }); };
  return (
    <li ref={ref} className={on ? "on" : ""}>
      <button className="verse" onClick={() => seek(a.start + 0.01)}>
        <span className="where"><b>{SURAHS[v.surah - 1]}{v.ayah ? ` ${v.ayah}` : ", basmalah"}</b><span className="num">{clock(a.start)}</span>{a.confidence < 0.75 && <em>Periksa</em>}</span>
        <span lang="ar" dir="rtl">{quran.words.slice(v.first + a.fromWord, v.first + a.toWord).join(" ")}{v.ayah > 0 && a.toWord === v.count && <span className="rosette">{"\u00A0" + ayahMark(v.ayah, "circle")}</span>}</span>
      </button>
      {!locked && <button className="plain" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Tutup" : "Ubah"}</button>}
      {open && !locked && <div className="edit">
        <select aria-label="Surah" value={v.surah} onChange={(e) => pick(quran.verses.findIndex((x) => x.surah === +e.target.value && x.ayah === 1))}>{SURAHS.map((s, i) => <option key={s} value={i + 1}>{i + 1}. {s}</option>)}</select>
        <select aria-label="Ayat" value={a.verse} onChange={(e) => pick(+e.target.value)}>{inSurah.map(([x, i]) => <option key={i} value={i}>{x.ayah || "Basmalah"}</option>)}</select>
        {(["start", "end"] as const).map((k) => <span key={k}><label>{k === "start" ? "Mulai" : "Selesai"}<input key={a[k]} className="num" defaultValue={clock(a[k])} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onBlur={(e) => { const t = parseClock(e.target.value); if (t === null) e.target.value = clock(a[k]); else if (Math.abs(t - a[k]) > 0.05) k === "start" ? move(t, a.end) : move(a.start, t); }} /></label><button title={`Pakai ${clock(time)}`} onClick={() => (k === "start" ? move(time, a.end) : move(a.start, time))}>Posisi putar</button></span>)}
        <button className="danger" onClick={remove}>Hapus ayat</button>
      </div>}
    </li>
  );
}
