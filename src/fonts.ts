// Fonts for the subtitles, served with the app. All are under the SIL Open Font License, except that of the
// Madinah mushaf (app.css), which may be used and passed on free of charge but not sold or changed.
// Served this way,
// so a video looks the same whichever computer makes it.
import "@fontsource/amiri/400.css";
import "@fontsource/amiri-quran/400.css";
import "@fontsource/scheherazade-new/400.css";
import "@fontsource/noto-naskh-arabic/400.css";
import "@fontsource/lateef/400.css";
import "@fontsource/plus-jakarta-sans/400.css"; import "@fontsource/plus-jakarta-sans/500.css"; import "@fontsource/plus-jakarta-sans/600.css"; import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/inter/400.css"; import "@fontsource/inter/700.css";
import "@fontsource/poppins/400.css"; import "@fontsource/poppins/700.css";
import "@fontsource/montserrat/400.css"; import "@fontsource/montserrat/700.css";
import "@fontsource/lora/400.css"; import "@fontsource/lora/700.css";
import "@fontsource/oswald/400.css"; import "@fontsource/oswald/700.css";
import "@fontsource/plus-jakarta-sans/400-italic.css";
import "@fontsource/inter/400-italic.css";
import "@fontsource/poppins/400-italic.css";
import "@fontsource/montserrat/400-italic.css";
import "@fontsource/lora/400-italic.css";
import type { Cue } from "./cues.ts";
import { arabicFont, meaningFont, secondFont, type Look } from "./look.ts";

/** A canvas does not wait for fonts: without this the first pictures would be drawn in another one. */
export async function loadFonts(look: Look, cues: Cue[]) {
  const unique = (s: string) => [...new Set(s)].join("");
  const arabic = unique(cues.map((c) => c.arabic + c.number).join("")) || "بسم", latin = unique(cues.map((c) => c.meaning + c.reference).join("")) + "Aa";
  await Promise.all([document.fonts.load(arabicFont(look, 40), arabic), document.fonts.load(meaningFont(look, 40), latin + latin.toUpperCase()), document.fonts.load(secondFont(look, 40), unique(cues.map((c) => c.second).join("")) + "Aaāḥ")]);
}
