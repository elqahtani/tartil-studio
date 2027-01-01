// The picture that stands for a video: a frame of the recording with the name of the surah on it.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from "mediabunny";
import { composeFrame, isUpright, SAFE, sizeOf, type Framing, type Size } from "./frame.ts";
import { arabicFont, layOutVerse, translucent, type Look } from "./look.ts";

export interface ThumbLook { layout: "tengah" | "kiri" | "bawah"; arabic: boolean; /** such as the name of the reciter */ note: string; colour: string; accent: string; /** 0..1 */ dark: number; /** 1 is the usual size */ size: number }
export const DEFAULT_THUMB: ThumbLook = { layout: "tengah", arabic: true, note: "", colour: "#ffffff", accent: "#f5cf4d", dark: 0.55, size: 1 };
export interface ThumbText { arabic: string; title: string; sub: string }
type Ctx = CanvasRenderingContext2D;
type Source = Parameters<typeof composeFrame>[2];

// With the spelling of names that is usual today.
const NAMES = "الفاتحة,البقرة,آل عمران,النساء,المائدة,الأنعام,الأعراف,الأنفال,التوبة,يونس,هود,يوسف,الرعد,إبراهيم,الحجر,النحل,الإسراء,الكهف,مريم,طه,الأنبياء,الحج,المؤمنون,النور,الفرقان,الشعراء,النمل,القصص,العنكبوت,الروم,لقمان,السجدة,الأحزاب,سبأ,فاطر,يس,الصافات,ص,الزمر,غافر,فصلت,الشورى,الزخرف,الدخان,الجاثية,الأحقاف,محمد,الفتح,الحجرات,ق,الذاريات,الطور,النجم,القمر,الرحمن,الواقعة,الحديد,المجادلة,الحشر,الممتحنة,الصف,الجمعة,المنافقون,التغابن,الطلاق,التحريم,الملك,القلم,الحاقة,المعارج,نوح,الجن,المزمل,المدثر,القيامة,الإنسان,المرسلات,النبأ,النازعات,عبس,التكوير,الانفطار,المطففين,الانشقاق,البروج,الطارق,الأعلى,الغاشية,الفجر,البلد,الشمس,الليل,الضحى,الشرح,التين,العلق,القدر,البينة,الزلزلة,العاديات,القارعة,التكاثر,العصر,الهمزة,الفيل,قريش,الماعون,الكوثر,الكافرون,النصر,المسد,الإخلاص,الفلق,الناس".split(",");
export const arabicName = (index: number) => (index < 0 ? "" : `سورة ${NAMES[index]}`);

const latin = (look: Look, px: number, bold = true) => `${bold ? 700 : 400} ${px}px "${look.meaningFont}", system-ui, sans-serif`;
export const loadThumbFonts = (look: Look, text: string) => Promise.all([document.fonts.load(arabicFont(look, 40), "سورة الرحمن"), document.fonts.load(latin(look, 40), `Aa${text}`), document.fonts.load(latin(look, 40, false), `Aa${text}`)]);

export function drawThumbnail(ctx: Ctx, out: Size, source: Source, text: ThumbText, thumb: ThumbLook, look: Look, framing: Framing) {
  const [W, H] = out, unit = (Math.min(W, H) / 100) * thumb.size, upright = isUpright(out), { layout } = thumb;
  composeFrame(ctx, out, source, undefined, 0, { ...look, darkening: 0 }, framing);
  ctx.save();
  // Evenly dark behind text in the middle, otherwise only on the side the text is on.
  const shade = layout === "tengah" ? null : layout === "kiri" && !upright ? ctx.createLinearGradient(0, 0, W * 0.85, 0) : ctx.createLinearGradient(0, H, 0, H * 0.25);
  if (shade) { shade.addColorStop(0, translucent("#000000", Math.min(1, thumb.dark * 1.35))); shade.addColorStop(0.5, translucent("#000000", thumb.dark * 0.85)); shade.addColorStop(1, translucent("#000000", 0)); }
  ctx.fillStyle = shade ?? translucent("#000000", thumb.dark * 0.9); if (source) ctx.fillRect(0, 0, W, H);

  const side = upright ? SAFE : { top: 0.08, bottom: 0.08, left: 0.07, right: 0.07 }, left = layout === "kiri";
  const room = W * (1 - side.left - side.right) * (left && !upright ? 0.72 : 1), x = left ? W * side.left : W * side.left + (W * (1 - side.left - side.right)) / 2;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = left ? "left" : "center"; ctx.lineJoin = "round";
  const arabic = thumb.arabic && text.arabic ? text.arabic : "";
  const rows: { text: string; font: string; up: number; down: number; gap: number; colour: string; rtl: boolean; size: number }[] = [];
  const put = (words: string, base: number, fontOf: (px: number) => string, colour: string, gap: number, rtl = false) => {
    if (!words.trim()) return;
    const measure = (t: string) => ctx.measureText(t).width; let size = base * unit, lines: string[];
    for (;; size *= 0.95) { ctx.font = fontOf(size); ctx.direction = rtl ? "rtl" : "ltr"; lines = layOutVerse(measure, words.trim(), "", room).lines; if (size < unit || (lines.length <= (rtl ? 1 : 2) && lines.every((l) => measure(l) <= room))) break; }
    lines.forEach((t, i) => { const ink = ctx.measureText(t); rows.push({ text: t, font: fontOf(size), up: rtl ? ink.actualBoundingBoxAscent : size * 0.74, down: rtl ? ink.actualBoundingBoxDescent : size * 0.2, gap: i ? size * 0.2 : gap * unit, colour, rtl, size }); });
  };
  put(arabic, 17, (px) => arabicFont(look, px), thumb.colour, 0, true);
  put(text.title, arabic ? 9.5 : 15, (px) => latin(look, px), thumb.colour, 4.5);
  put(text.sub, arabic ? 6 : 7.5, (px) => latin(look, px), thumb.accent, 2.6);
  put(thumb.note, 4, (px) => latin(look, px, false), thumb.colour, 3.6);
  const tall = rows.reduce((n, r, i) => n + r.up + r.down + (i ? r.gap : 0), 0), top = H * side.top, free = H * (1 - side.top - side.bottom), fit = Math.min(1, free / (tall || 1));
  let y = top + (free - tall * fit) * (layout === "bawah" || (left && upright) ? 1 : 0.5);
  // More than fits, such as a long title at a large size, becomes smaller as a whole.
  ctx.translate(x, y); ctx.scale(fit, fit); y = 0;
  rows.forEach((r, i) => {
    y += (i ? r.gap : 0) + r.up; ctx.font = r.font; ctx.fillStyle = r.colour; ctx.direction = r.rtl ? "rtl" : "ltr";
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = r.size * 0.18; ctx.shadowOffsetY = r.size * 0.03; ctx.fillText(r.text, 0, y); y += r.down;
  });
  ctx.restore();
}

/** Video sites refuse larger ones. */
const LARGEST = 2_000_000;
export async function thumbnailFile(job: { file: File; time: number; text: ThumbText; thumb: ThumbLook; look: Look; framing: Framing }): Promise<Blob> {
  const { file, time, text, thumb, look, framing } = job;
  using input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack(), canvas = document.createElement("canvas");
  await loadThumbFonts(look, text.title + text.sub + thumb.note);
  let frame = null;
  if (track) { const sink = new VideoSampleSink(track); frame = (await sink.getSample(time)) ?? (await sink.getSample(await track.getFirstTimestamp())); if (!frame) throw new Error("Gambar tidak bisa diambil dari video ini."); }
  const size: Size | null = frame && [frame.displayWidth, frame.displayHeight], out = sizeOf(framing.ratio, size); [canvas.width, canvas.height] = out;
  drawThumbnail(canvas.getContext("2d")!, out, frame && { size: size!, draw: (c, x, y, w, h) => frame!.draw(c, x, y, w, h) }, text, thumb, look, framing);
  frame?.close();
  for (let quality = 0.92; ; quality -= 0.1) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality)); if (!blob) throw new Error("Thumbnail gagal dibuat.");
    if (blob.size <= LARGEST || quality < 0.4) return blob;
  }
}
