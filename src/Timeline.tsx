import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Ayah } from "./cues.ts";
import type { Quran } from "./quran.ts";
import { clock } from "./shared.ts";
import { useTheme } from "./theme.tsx";

interface Props { ayahs: Ayah[]; quran: Quran; peaks: number[]; length: number; time: number; zoom: number; playing: boolean; locked: boolean; active?: string; picked?: string; /** the videos it is cut into */ cuts?: { id: string; start: number; end: number; on: boolean; now: boolean }[]; seek: (t: number) => void; select: (id: string) => void; move: (id: string, start: number, end: number) => void }

export function Timeline({ ayahs, quran, peaks, length, time, zoom, playing, locked, active, picked, cuts, seek, select, move }: Props) {
  const box = useRef<HTMLDivElement>(null), wave = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState(800), [left, setLeft] = useState(0), [drag, setDrag] = useState<{ id: string; start: number; end: number } | null>(null);
  // At the lowest zoom everything fits; at the highest, a second is 90 px wide.
  const fit = length ? room / length : 1, scale = fit * (Math.max(1, 90 / fit) ** zoom), width = Math.max(room, length * scale);
  useEffect(() => { const o = new ResizeObserver(([e]) => setRoom(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect(); }, []);
  const now = useRef(time); now.current = time;
  useLayoutEffect(() => { const b = box.current!; b.scrollLeft = now.current * scale - b.clientWidth / 2; }, [scale]);
  useEffect(() => { const b = box.current!; if (playing && (time * scale > b.scrollLeft + b.clientWidth * 0.9 || time * scale < b.scrollLeft)) b.scrollLeft = time * scale - b.clientWidth * 0.1; }, [time, playing, scale]);
  const theme = useTheme();
  // Only what can be seen is drawn: an hour at full zoom would be wider than a canvas can be.
  useEffect(() => {
    const c = wave.current!, dpr = devicePixelRatio || 1, h = 36; c.width = room * dpr; c.height = h * dpr;
    const ctx = c.getContext("2d")!; ctx.scale(dpr, dpr); ctx.fillStyle = getComputedStyle(c).color;
    for (let x = 0; x < room; x += 3) { const a = Math.floor(((left + x) / scale) * 10), b = Math.max(a + 1, Math.floor(((left + x + 3) / scale) * 10)); let p = 0; for (let i = a; i < b && i < peaks.length; i++) p = Math.max(p, peaks[i]); const s = Math.max(1, (p / 99) * (h - 4)); ctx.fillRect(x, (h - s) / 2, 2, s); }
  }, [peaks, left, room, scale, theme]);
  const at = (x: number) => Math.max(0, Math.min(length, (x - box.current!.getBoundingClientRect().left + box.current!.scrollLeft) / scale));
  const scrub = (e: React.PointerEvent) => { if (e.buttons) seek(at(e.clientX)); };
  const pull = (e: React.PointerEvent, a: Ayah, side: "start" | "end") => {
    e.stopPropagation(); e.preventDefault(); select(a.id);
    const i = ayahs.indexOf(a), low = ayahs[i - 1]?.end ?? 0, high = ayahs[i + 1]?.start ?? length;
    const place = (x: number) => { const t = at(x); return side === "start" ? { id: a.id, start: Math.max(Math.min(low, a.start), Math.min(t, a.end - 0.2)), end: a.end } : { id: a.id, start: a.start, end: Math.min(Math.max(high, a.end), Math.max(t, a.start + 0.2)) }; };
    let last = { id: a.id, start: a.start, end: a.end };
    const go = (m: PointerEvent) => { last = place(m.clientX); setDrag(last); };
    const done = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", done); removeEventListener("pointercancel", done); setDrag(null); if (last.start !== a.start || last.end !== a.end) move(a.id, last.start, last.end); };
    addEventListener("pointermove", go); addEventListener("pointerup", done); addEventListener("pointercancel", done);
  };
  const step = [0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600].find((s) => s * scale >= 70) ?? 1200, ticks: number[] = [];
  for (let t = Math.floor(left / scale / step) * step; t <= Math.min(length, (left + room) / scale); t += step) ticks.push(t);
  return (
    <div ref={box} className="strip" onScroll={(e) => setLeft(e.currentTarget.scrollLeft)}>
      <div style={{ width }} className={cuts ? "cutting" : ""}>
        <div className="ruler" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(at(e.clientX)); }} onPointerMove={scrub}>{ticks.map((t) => <span key={t} className="num" style={{ left: t * scale }}>{clock(t).replace(/\.0$/, "")}</span>)}</div>
        {cuts && <div className="cuts">{length > 0 && cuts.map((c, i) => <button key={c.id} tabIndex={-1} className={`num${c.now ? " on" : ""}${c.on ? "" : " off"}`} style={{ left: c.start * scale, width: Math.max(3, (c.end - c.start) * scale - 2) }} onClick={() => seek(c.start)}>{(c.end - c.start) * scale > 18 && i + 1}</button>)}</div>}
        <div className="blocks">{length > 0 && ayahs.map((a) => {
          const p = drag?.id === a.id ? drag : a, w = (p.end - p.start) * scale, v = quran.verses[a.verse];
          if (p.end * scale < left - 50 || p.start * scale > left + room + 50) return null;
          return <div key={a.id} className={`block${a.id === active ? " on" : ""}${a.id === picked ? " picked" : ""}${a.confidence < 0.75 ? " unsure" : ""}`} style={{ left: p.start * scale, width: Math.max(2, w - 2) }}>
            <button tabIndex={-1} onClick={() => { select(a.id); seek(a.start + 0.01); }} title={`${v.surah}:${v.ayah}`}>{w > 26 && v.ayah > 0 && <b className="num">{v.ayah}</b>}{w > 80 && <span lang="ar" dir="rtl">{v.text}</span>}</button>
            {!locked && w > 44 && <><i className="grip" onPointerDown={(e) => pull(e, a, "start")} /><i className="grip end" onPointerDown={(e) => pull(e, a, "end")} /></>}
          </div>;
        })}</div>
        <canvas ref={wave} className="wave" style={{ width: room }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(at(e.clientX)); }} onPointerMove={scrub} />
        <div className="head" style={{ transform: `translateX(${time * scale}px)` }} />
      </div>
    </div>
  );
}
