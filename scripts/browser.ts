// A throwaway headless Chrome with the app in it. Needs `npm run dev` and a file in test/audio.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
export async function openApp(media: string, shots: string, tag = media.replace(/\W/g, "_")) {
  const profile = mkdtempSync(join(tmpdir(), "tartil-"));
  const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--window-size=1440,900", "--no-first-run", ...(process.env.APP_URL ? ["--ignore-certificate-errors"] : []), "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const port = await new Promise<string>((ok) => chrome.stderr.on("data", (d) => { const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(d)); if (m) ok(m[1]); }));
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: any) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const waiting = new Map<number, (v: any) => void>();
  ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.id) waiting.get(m.id)?.(m); else if (m.method === "Runtime.exceptionThrown") console.log("PAGE ERROR", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") console.log("CONSOLE", m.params.args.map((a: any) => a.value ?? a.description).join(" ")); };
  const send = (method: string, params = {}) => new Promise<any>((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression: string) => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
  const shot = async (name: string) => writeFileSync(join(shots, `${tag}-${name}.png`), Buffer.from((await send("Page.captureScreenshot")).result.data, "base64"));
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await send("Page.navigate", { url: process.env.APP_URL ?? "http://localhost:5180/" }); await sleep(2500); await shot("1-start");
  await run(`const b=await(await fetch('data:${media.endsWith("mp3") ? "audio/mpeg" : "video/mp4"};base64,${readFileSync(new URL(`../test/audio/${media}`, import.meta.url)).toString("base64")}')).blob();const d=new DataTransfer();d.items.add(new File([b],'${media}',{type:b.type}));const i=document.querySelector('#file');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,400));[...document.querySelectorAll('button')].find(b=>b.textContent==='Kenali ayat').click()`);
  const click = (t: string, where = "button") => run(`const b=[...document.querySelectorAll('${where}')].find(b=>b.textContent.trim().startsWith('${t}')||b.ariaLabel==='${t}');if(!b)throw new Error('no button ${t}');b.click();await new Promise(r=>setTimeout(r,350))`);
  /** Downloads are kept in the page instead, for grab to write out. */
  const catchFiles = () => run(`window.saved={};const make=URL.createObjectURL;URL.createObjectURL=b=>{window.last=b;return make(b)};HTMLAnchorElement.prototype.click=function(){window.saved[this.download]=window.last}`);
  const grab = async () => { for (const n of await run(`return Object.keys(window.saved)`)) writeFileSync(join(shots, n), Buffer.from(await run(`const u=new Uint8Array(await window.saved[${JSON.stringify(n)}].arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)`), "base64")); };
  const close = async () => { ws.close(); const gone = new Promise((r) => chrome.once("exit", r)); chrome.kill(); await Promise.race([gone, sleep(4000)]); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); };
  return { send, run, shot, sleep, click, catchFiles, grab, close };
}
