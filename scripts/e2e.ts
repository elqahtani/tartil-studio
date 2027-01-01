// Drives the real app. usage: node scripts/e2e.ts <media> <shots folder> [mp4]
import { openApp } from "./browser.ts";
const [media, shots, video] = process.argv.slice(2), { send, run, shot, sleep, click, catchFiles, grab, close } = await openApp(media, shots);
try {
  const began = Date.now(); await sleep(6000); await shot("2-listening");
  for (;;) { const s = await run(`return {busy:!!document.querySelector('.progress'),error:document.querySelector('.error')?.textContent,n:document.querySelectorAll('.list li').length,note:document.querySelector('.note')?.textContent}`); if (!s.busy) { console.log(media, JSON.stringify(s), `${((Date.now() - began) / 1000).toFixed(0)}s`); break; } if (Date.now() - began > 90000) throw new Error("timeout " + JSON.stringify(s)); await sleep(500); }
  console.log(await run(`return [...document.querySelectorAll('.where')].map(e=>e.textContent).join(' | ')`));
  await run(`const v=document.querySelector('video');v.currentTime=Math.min(v.duration*0.64,40);await new Promise(r=>setTimeout(r,700))`); await shot("3-work");
  for (const r of ["9:16", "1:1", "4:5"]) { await click(r, ".ratios button"); await shot(`4-${r.replace(":", "x")}`); }
  const tab = (t: string) => click(t, ".sections button");
  await tab("Tata letak");
  if (await run(`return !!document.querySelector('.framing .pair')`)) {
    await click("9:16", ".ratios button");
    const c = await run(`const r=document.querySelector('.frame canvas').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/3}`), at = () => run(`return [...document.querySelectorAll('.framing [type=range]')].map(i=>i.value).join()`), was = await at();
    const m = (type: string, x: number, buttons: number) => send("Input.dispatchMouseEvent", { type, x, y: c.y, button: "left", buttons, clickCount: 1 });
    await m("mousePressed", c.x, 1); await m("mouseMoved", c.x + 60, 1); await m("mouseMoved", c.x + 120, 1); await m("mouseReleased", c.x + 120, 0); await sleep(300);
    console.log("zoom,x,y", was, "->", await at(), "| playing:", await run(`return !document.querySelector('video').paused`)); await shot("5-geser");
    await click("Video utuh"); await shot("5-utuh"); await click("Layar penuh");
  }
  // The number of the verse stays on the line
  for (const r of ["9:16", "16:9"]) { await click(r, ".ratios button"); for (const k of [0, 2, 4, 5, 6]) { if (!(await run(`return !!document.querySelectorAll('.list .verse')[${k}]`))) continue; await run(`document.querySelectorAll('.list .verse')[${k}].click();await new Promise(r=>setTimeout(r,500))`); await shot(`n-${r.replace(":", "x")}-${k}`); } }
  await run(`const v=document.querySelector('video');v.currentTime=Math.min(v.duration*0.64,40);await new Promise(r=>setTimeout(r,500))`);
  // Fonts, ready-made looks and lengths
  const pressed = (t: string, where: string) => run(`const b=[...document.querySelectorAll('${where}')].find(b=>b.textContent.trim().startsWith('${t}'));b.scrollIntoView({block:'center'});b.click();await new Promise(r=>setTimeout(r,500))`);
  const count = () => run(`[...document.querySelectorAll('.sections button')].at(-1).click();await new Promise(r=>setTimeout(r,150));return document.querySelector('.count').textContent`);
  const picture = () => run(`const c=document.querySelector('.frame canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<d.length;i+=4)h=(h*31+d[i])|0;return h`);
  const seen = new Set<number>();
  await tab("Arab");
  for (const f of ["Mushaf Madinah", "Amiri Quran", "Scheherazade", "Noto Naskh", "Lateef", "Amiri"]) { await pressed(f, ".fonts:not(.two) button"); seen.add(await picture()); await shot(`f-${f.replace(" ", "")}`); }
  await tab("Terjemahan");
  for (const f of ["Inter", "Poppins", "Montserrat", "Lora", "Oswald", "Jakarta"]) { await pressed(f, ".fonts.two button"); seen.add(await picture()); }
  console.log("different pictures from 12 font choices (the last repeats the first):", seen.size);
  for (const g of ["Studio", "Film"]) for (const r of ["16:9", "9:16"]) { await click(r, ".ratios button"); await tab("Gaya"); await run(`const b=[...document.querySelectorAll('.styles button')].find(b=>b.textContent.endsWith('${g}'));b.click();await new Promise(r=>setTimeout(r,900))`); console.log(g, r, await count()); await shot(`g-${g}-${r.replace(":", "x")}`); }
  await tab("Gaya");
  for (const g of ["Mushaf", "Kotak", "Tegas"]) { await run(`const b=[...document.querySelectorAll('.styles button')].find(b=>b.textContent.endsWith('${g}'));b.click();await new Promise(r=>setTimeout(r,500))`); await shot(`g-${g}`); }
  await tab("Tata letak");
  for (const [by, t] of [["1 baris", "baris"], ["Ayat", "ayat"], ["Huruf", "huruf"], ["Kata", "kata"]]) { await pressed(by, ".settings .pair button"); if (t === "kata") await run(`const i=document.querySelector('[aria-label="Paling banyak"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'2');i.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,300))`); console.log(t, await count()); }
  await shot("g-pendek");
  // Pull the end of the second verse with the mouse, then take it back
  await run(`const z=document.querySelector('.transport [type=range]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(z,'0.5');z.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,300));document.querySelector('.strip').scrollLeft=0;await new Promise(r=>setTimeout(r,300))`);
  const times = () => run(`return [...document.querySelectorAll('.block')].slice(0,3).map(b=>Math.round(parseFloat(b.style.left))+'+'+Math.round(parseFloat(b.style.width))).join(' ')`);
  const g = await run(`const r=document.querySelectorAll('.block')[0].querySelector('.grip.end').getBoundingClientRect();return {x:r.x+4,y:r.y+15}`), before = await times();
  const mouse = (type: string, x: number, buttons: number) => send("Input.dispatchMouseEvent", { type, x, y: g.y, button: "left", buttons, clickCount: 1 });
  await mouse("mousePressed", g.x, 1); await mouse("mouseMoved", g.x - 15, 1); await mouse("mouseMoved", g.x - 30, 1); await mouse("mouseReleased", g.x - 30, 0); await sleep(300);
  const after = await times(); await shot("6-timeline"); await click("Urungkan"); console.log("drag", before, "->", after, "| undone:", (await times()) === before);
  await catchFiles();
  await click("Ekspor"); for (const k of ["SRT", "VTT", "ASS"]) await click(k);
  if (video) {
    await run(`[...document.querySelectorAll(".bar button")].at(-1).click();await new Promise(r=>setTimeout(r,300));document.querySelector(".sections button").click();await new Promise(r=>setTimeout(r,300));[...document.querySelectorAll(".styles button")].find(b=>b.textContent.endsWith("Studio")).click();await new Promise(r=>setTimeout(r,900));[...document.querySelectorAll(".bar button")].at(-1).click();await new Promise(r=>setTimeout(r,300))`);
    await run(`for(const l of document.querySelectorAll('.settings label')){const i=l.querySelector('input');if(i&&!i.checked){i.click();await new Promise(r=>setTimeout(r,60))}}`); await shot("7-ekspor");
    const t = Date.now(); await click("Simpan ");
    for (;;) { await sleep(500); const s = await run(`return {busy:!!document.querySelector('.progress'),error:document.querySelector('.error')?.textContent,saved:Object.keys(window.saved)}`); if (!s.busy) { console.log("export", JSON.stringify(s), `${((Date.now() - t) / 1000).toFixed(0)}s`); break; } if (Date.now() - t > 80000) throw new Error("export timeout"); }
  }
  for (const t of ["Gaya", "Arab", "Terjemahan", "Tata letak"]) { if (await run(`return !document.querySelector(".sections")`)) await run(`[...document.querySelectorAll(".bar button")].at(-1).click();await new Promise(r=>setTimeout(r,300))`); await tab(t); await shot(`u-${t.replace(" ", "")}`); }
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await sleep(300); await shot("u-gelap");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  for (const t of ["Ukuran", "Ayat", "Pengaturan"]) { await click(t, ".tabs button"); await shot(`8-hp-${t}`); }
  console.log("sideways overflow on phone:", await run(`return Math.max(innerWidth,document.documentElement.scrollWidth)-390`));
  await grab();
} catch (e) { console.log("FAILED", e); await shot("failed"); } finally { await close(); }
process.exit();
