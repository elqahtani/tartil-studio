// The button for light and dark. usage: node scripts/e2e-theme.ts <media> <shots folder>
import { openApp } from "./browser.ts";
const [media, shots] = process.argv.slice(2), { send, run, shot, sleep, click, close } = await openApp(media, shots, "tema");
const look = () => run(`return [getComputedStyle(document.body.parentElement).backgroundColor,getComputedStyle(document.querySelector('.wave')).color,localStorage.getItem('tartil:tema'),document.querySelector('.theme').title].join(' ')`);
try {
  for (let i = 0; i < 100 && (await run(`return !!document.querySelector('.progress')`)); i++) await sleep(400);
  console.log("device light:", await look()); await shot("terang"); await click("Mode gelap"); console.log("chosen dark:", await look()); await shot("gelap");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300); await shot("hp"); console.log("overflow:", await run(`return Math.max(innerWidth,document.documentElement.scrollWidth)-390`));
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.reload"); await sleep(2500); console.log("after reload:", await run(`return document.documentElement.dataset.theme+' '+document.querySelector('.theme').title`)); await shot("awal");
  await click("Mode terang"); console.log("back:", await run(`return '['+document.documentElement.dataset.theme+'] '+localStorage.getItem('tartil:tema')`));
} catch (e) { console.log("FAILED", e); await shot("failed"); } finally { await close(); }
process.exit();
