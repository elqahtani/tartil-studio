// Cuts a recording into videos and makes thumbnails in the real app. usage: node scripts/e2e-clips.ts <media> <verses per video> <shots folder> [how many to save]
import { openApp } from "./browser.ts";
const [media, size, shots, most = "3"] = process.argv.slice(2), { send, run, shot, sleep, click, catchFiles, grab, close } = await openApp(media, shots, `c-${media.replace(/\W/g, "_")}`);
const idle = async (what: string, limit: number) => { const t = Date.now(); for (;;) { await sleep(400); const s = await run(`return {busy:!!document.querySelector('.progress'),error:document.querySelector('.error')?.textContent}`); if (!s.busy) return console.log(what, s.error ?? "ok", `${((Date.now() - t) / 1000).toFixed(0)}s`); if (Date.now() - t > limit) throw new Error(`timeout: ${what}`); } };
const fill = (label: string, value: string) => run(`const i=document.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(i.constructor.prototype,'value').set.call(i,${JSON.stringify(value)});i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input',{bubbles:true}));await new Promise(r=>setTimeout(r,500))`);
const list = () => run(`return [...document.querySelectorAll('.clip')].map(c=>c.innerText.replace(/\\n+/g,' · ')).join(' | ')+'  ['+document.querySelector('.clipcount').textContent+']'`);
try {
  await idle("listen", 60000); await catchFiles();
  await click("Potong", ".modes button"); console.log("5 each:", await list()); await fill("Ayat per video", size); console.log(size, "each:", await list()); await shot("1-potong");
  await click("Kurangi satu ayat dari video 1"); console.log("one less:", await list()); await click("Tambah satu ayat ke video 1"); console.log("one more:", await list()); await click("Susun ulang");
  // Playing a part stops at its end
  const first = await run(`const v=document.querySelector('video'),b=[...document.querySelectorAll('.cuts button')],w=parseFloat(document.querySelector('.strip>div').style.width);v.playbackRate=8;document.querySelectorAll('.clip')[0].click();await new Promise(r=>v.addEventListener('pause',r,{once:true}));v.playbackRate=1;const c=b[0].style;return {stopped:v.currentTime,end:(parseFloat(c.left)+parseFloat(c.width)+2)/w*v.duration}`); console.log("played to", JSON.stringify(first));
  await click("9:16", ".ratios button");
  await run(`for(const i of [...document.querySelectorAll('.clips input')].slice(${most}))i.click();await new Promise(r=>setTimeout(r,300))`); await shot("2-tegak");
  await click("Simpan ", ".settings .primary"); await sleep(1200); await shot("3-simpan"); await idle("save", 75000);
  await click("Thumbnail", ".modes button"); await sleep(500); await shot("4-thumb-9x16");
  await click("16:9", ".ratios button"); await shot("5-thumb-16x9"); await fill("Nama qari atau channel", "Murottal Tartil"); await fill("Judul", "Judul yang cukup panjang supaya harus turun ke baris kedua"); await click("Kiri", ".settings .pair button"); await shot("6-thumb-kiri");
  await click("Kembalikan", ".settings .headed button"); await click("Bawah", ".settings .pair button"); await click("1:1", ".ratios button"); await shot("7-thumb-bawah"); await click("Tengah", ".settings .pair button"); await click("16:9", ".ratios button");
  await click("Simpan thumbnail", ".settings button"); await idle("thumbnail", 15000);
  await click("Subtitle", ".modes button"); await shot("8-subtitle");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await click("Potong", ".modes button"); await shot("9-gelap");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  for (const t of ["Potong", "Thumbnail", "Ukuran"]) { await click(t, ".tabs button"); await shot(`hp-${t}`); }
  console.log("sideways overflow on phone:", await run(`return Math.max(innerWidth,document.documentElement.scrollWidth)-390`));
  console.log("files:", (await run(`return Object.keys(window.saved)`)).join(" ")); await grab();
} catch (e) { console.log("FAILED", e); await shot("failed"); } finally { await close(); }
process.exit();
