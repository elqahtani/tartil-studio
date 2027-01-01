import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
// .gz files are data here: a server that adds "Content-Encoding: gzip" would make browsers unpack them.
const rawGzip: Plugin = { name: "raw-gzip", configureServer: (s) => void s.middlewares.use((q, r, n) => { if (q.url?.includes(".gz")) { const set = r.setHeader.bind(r); r.setHeader = (k, v) => (k.toLowerCase() === "content-encoding" ? r : set(k, v)); } n(); }) };
export default defineConfig({ plugins: [react(), rawGzip], worker: { format: "es" }, server: { port: 5180 }, preview: { port: 5181 } });
