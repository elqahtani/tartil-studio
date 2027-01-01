// The first page, light, dark and on a phone; and that nothing can be sent elsewhere. usage: node scripts/e2e-landing.ts <media> <shots folder>
import { openApp } from "./browser.ts";
const [media, shots] = process.argv.slice(2), { send, run, shot, sleep, click, close } = await openApp(media, shots, "depan");
const wide = (width: number, height: number, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
try {
  await send("Page.reload"); await sleep(3000); await shot("1"); await click("9:16", ".demo button"); await click("Mushaf", ".demo button"); await sleep(600); await shot("2"); await click("16:9", ".demo button"); await click("Studio", ".demo button");
  const tall = await run(`return document.documentElement.scrollHeight`); await wide(1440, tall); await sleep(600); await shot("3-penuh");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await sleep(400); await shot("4-gelap");
  await wide(390, 844, true); await sleep(400); console.log("overflow:", await run(`return Math.max(innerWidth,document.documentElement.scrollWidth)-390`)); await wide(390, await run(`return document.documentElement.scrollHeight`), true); await sleep(500); await shot("5-hp");
  console.log("requests to others:", await run(`return performance.getEntriesByType('resource').filter(r=>!r.name.startsWith(location.origin)&&!/^(data|blob):/.test(r.name)).length`), "| sending elsewhere:", await run(`try{await fetch('https://example.com/',{method:'POST',mode:'no-cors',body:'x'});return 'ALLOWED'}catch(e){return 'blocked'}`));
} catch (e) { console.log("FAILED", e); await shot("failed"); } finally { await close(); }
process.exit();
