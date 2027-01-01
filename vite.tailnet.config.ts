// Serves dist/ on the Tailscale address only. HTTPS is needed: browsers switch WebCodecs off on plain http.
import { readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { defineConfig } from "vite";
// The address of this computer in the tailnet, unless TAILNET_HOST names another.
const host = process.env.TAILNET_HOST ?? Object.values(networkInterfaces()).flat().find((n) => n && /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(n.address))?.address;
if (!host) throw new Error("Tailscale tidak aktif. Nyalakan dulu, atau isi TAILNET_HOST.");
export default defineConfig({ preview: { host, port: 5181, strictPort: true, allowedHosts: [".ts.net"], https: { key: readFileSync(".cert/key.pem"), cert: readFileSync(".cert/cert.pem") } } });
