import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
// .gz files are data here: a server that adds "Content-Encoding: gzip" would make browsers unpack them.
const rawGzip: Plugin = { name: "raw-gzip", configureServer: (s) => void s.middlewares.use((q, r, n) => { if (q.url?.includes(".gz")) { const set = r.setHeader.bind(r); r.setHeader = (k, v) => (k.toLowerCase() === "content-encoding" ? r : set(k, v)); } n(); }) };
// Makes the browser itself refuse to send anything to another server. Not while developing, where Vite needs inline scripts.
const POLICY = "default-src 'self'; connect-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; form-action 'none'; object-src 'none'; base-uri 'none'";
const ownServerOnly: Plugin = { name: "own-server-only", apply: "build", transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLICY }, injectTo: "head-prepend" }] };
// Cloudflare takes files of at most 25 MiB, and the model is larger. The worker puts the parts together again.
const MODEL_PARTS = 2; let out = "";
const modelInParts: Plugin = { name: "model-in-parts", apply: "build", configResolved: (c) => { out = resolve(c.root, c.build.outDir); }, closeBundle: { order: "post", handler() {
  const path = join(out, "engine/ar.tzf.gz"), all = readFileSync(path), size = Math.ceil(all.length / MODEL_PARTS);
  for (let i = 0; i < MODEL_PARTS; i++) writeFileSync(`${path}.${i + 1}`, all.subarray(i * size, (i + 1) * size));
  rmSync(path);
} } };
export default defineConfig(({ command }) => ({ define: { MODEL_PARTS: command === "build" ? MODEL_PARTS : 1 }, plugins: [react(), rawGzip, ownServerOnly, modelInParts], worker: { format: "es" }, server: { port: 5180 }, preview: { port: 5181 } }));
