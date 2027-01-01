import { useEffect, useState } from "react";
type Theme = "light" | "dark";
const KEY = "tartil:tema", device = matchMedia("(prefers-color-scheme: dark)");
const chosen = (): Theme | null => { try { const t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : null; } catch { return null; } };
let own = chosen();
const now = (): Theme => own ?? (device.matches ? "dark" : "light");
const apply = () => { if (own) document.documentElement.dataset.theme = own; else delete document.documentElement.dataset.theme; };
apply();
const watchers = new Set<() => void>(), tell = () => watchers.forEach((w) => w());
device.addEventListener("change", tell);

/** As the device has it, until one is chosen here. */
export function useTheme(): Theme {
  const [theme, set] = useState(now);
  useEffect(() => { const w = () => set(now()); w(); watchers.add(w); return () => { watchers.delete(w); }; }, []);
  return theme;
}
export function ThemeButton() {
  const dark = useTheme() === "dark", label = dark ? "Mode terang" : "Mode gelap";
  const change = () => { const next: Theme = dark ? "light" : "dark"; own = next === (device.matches ? "dark" : "light") ? null : next; try { own ? localStorage.setItem(KEY, own) : localStorage.removeItem(KEY); } catch { /* lasts until the page is closed */ } apply(); tell(); };
  return <button className="plain icon theme" aria-label={label} title={label} onClick={change}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{dark ? <><circle cx="9" cy="9" r="3.2" /><path d="M9 1.5v1.6M9 14.9v1.6M1.5 9h1.6M14.9 9h1.6M3.7 3.7l1.1 1.1M13.2 13.2l1.1 1.1M14.3 3.7l-1.1 1.1M4.8 13.2l-1.1 1.1" /></> : <path d="M15 10.8A6.5 6.5 0 0 1 7.2 3 6.5 6.5 0 1 0 15 10.8Z" />}</svg></button>;
}
