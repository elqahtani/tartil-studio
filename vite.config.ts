import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
// .gz files are data here: a server that adds "Content-Encoding: gzip" would make browsers unpack them.
const rawGzip: Plugin = { name: "raw-gzip", configureServer: (s) => void s.middlewares.use((q, r, n) => { if (q.url?.includes(".gz")) { const set = r.setHeader.bind(r); r.setHeader = (k, v) => (k.toLowerCase() === "content-encoding" ? r : set(k, v)); } n(); }) };
// Makes the browser itself refuse to send anything to another server. Not while developing, where Vite needs inline scripts.
const POLICY = "default-src 'self'; connect-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; form-action 'none'; object-src 'none'; base-uri 'none'";
const ownServerOnly: Plugin = { name: "own-server-only", apply: "build", transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLICY }, injectTo: "head-prepend" }] };
export default defineConfig({ plugins: [react(), rawGzip, ownServerOnly], worker: { format: "es" }, server: { port: 5180 }, preview: { port: 5181 } });
