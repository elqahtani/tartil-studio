# Drawing: the look of a subtitle, and drawing it on a canvas

## Rules of this job
This is an independent rewrite for a web app. Your code must be your own design, made from this page and your general knowledge.
- Stay inside this folder. Do not open, list or search anything outside it: no other folder of this computer, no older version of this app, no other project, no conversation logs or memory files. (`node_modules` here is a link to installed packages; use it only to run `tsc`.)
- Do not use the web, and do not look at or recall a particular existing subtitle or Qur'an recognition project to follow its code. Textbook methods are fine.
- TypeScript that Node 24+ runs directly by removing types: no enums, no parameter properties; imports with `.ts` endings. No new packages.
- Short, readable code; a comment only where the reason is not obvious.
- Do not change the tests or data. You may add tests of your own in a separate file.
- Don't start servers or install anything. Keep scripts to about a minute.

One file, `src/look.ts`. Subtitles for Qur'an recitations: a line of Arabic, the Indonesian meaning under it, optionally an English one under that, and the name of the surah. The same code draws the preview and the exported video. `src/types.ts` has the types you are given.

## What a user can set (you decide names, grouping and units of the settings; comment the units)
- Arabic: font, size, colour. Indonesian: font, size, colour, bold, all capitals. English: size, colour; always italic, regular weight, in the Indonesian font. Surah name: its colour.
- Where the text stands from top to bottom of the free area, or automatic (the caller decides then); how much of the free width lines may use.
- How text is made readable: an outline with thickness and colour plus a soft shadow with a strength; or a rounded panel behind it with colour, opacity and roundness; or nothing.
- Separately: darkening of the picture towards the edge the text is at, with strength and colour.
- Whether the surah name stands under the text or in the top corner. Whether the verse number is in brackets or a circle (the caller makes the text of it).
- Whether the word being recited is coloured, and its colour. The plain background colour for recordings without a picture.
Settings are kept as JSON, compared and merged field by field (`{ ...look, ...change }`), so keep the object flat. The name of the type is `Look`.

## Exports
- `DEFAULT_LOOK`: white text, Arabic 7.5 and Indonesian 3.2 hundredths of the picture's shorter side, English 2.3 in yellow `#f5cf4d`, outline and shadow on, automatic place, full width, surah name below, number in brackets, dark background.
- `ARABIC_FONTS`, a list with a `name` and what you need to even out fonts that look small for their size and that need more height for their marks: Mushaf Madinah, Amiri, Amiri Quran, Scheherazade New, Noto Naskh Arabic, Lateef. "Mushaf Madinah" is also installed on computers under `kfgqpc_hafs_v3`: give it an extra field with that. Starting points for the evening out, relative to Amiri = 1: 1.05, 1, 0.95, 1.08, 0.92, 1.3; line heights 1.75, 1.75, 2.05, 1.75, 1.85, 1.45. A function that gives the entry for a look (Amiri if the name is unknown).
- `LATIN_FONTS: string[]`: Inter, Lora, Montserrat, Oswald, Plus Jakarta Sans, Poppins.
- Functions that give the canvas `font` string for the Arabic, the Indonesian and the English at a size in pixels, with sensible fallbacks.
- `STYLES`: ready-made looks, each with a name and the settings it changes (all except place, width and plain background, so that choosing one never keeps remains of another), and optionally `length` (`Partial<Length>`) and `english: true`. Names are fixed, in this order:
  - Studio: Mushaf Madinah, Inter bold, all white, no outline, faint shadow, strong dark blue-black darkening, surah name in the corner, number in a circle; length `{ by: "baris", minSeconds: 1 }`, english.
  - Film: like subtitles of films: Scheherazade New a little smaller, Inter with the Indonesian clearly larger (about 4.2), white, thin outline with shadow, corner, circle; the same length.
  - Bersih: the default. Mushaf: Amiri Quran and Lora in warm gold and cream. Tegas: Noto Naskh Arabic, Montserrat bold, thick outline, recited word coloured. Kotak: Scheherazade New and Inter on a panel.
- `translucent(hex, alpha)`: `#rrggbb` with an alpha of 0..1 as a CSS colour.
- `layOutVerse(measure, text, mark, room): { lines: string[]; scale: number }`: divides a text over lines no wider than `room`. `measure(text)` gives a width. As few lines as possible, and of similar length rather than one full line and one lone word. `mark` is the verse number ("" if none): it always shares a line with the last word, joined by a space. If only the mark makes an extra line necessary, make everything smaller instead, by as little as needed, to no less than 0.8. Words are never cut. See the test.
- `lineRuler(look, line, unit): Ruler`: measures texts on a canvas of its own: how much of the usable line each takes up (1 = exactly one line). `line` is the free width in pixels before the user's width setting; `unit` is the pixels in one hundredth of size. Called for thousands of words, so it must be cheap.
- `drawSubtitle(ctx, cue, time, look, width, height, inset, place)`: draws the block, centred in the free area; `place` 0..100 puts it from the top to the bottom of that area without leaving it. Sizes are in hundredths of the shorter side. Order: Arabic with its number, Indonesian, English, and the surah name if it stands below. Texts that are empty take no space. Both meanings keep the order of their lines. With word colouring, the word is the last one in `cue.starts` (one time per Arabic word) that has begun at `time`; it has to be painted precisely over the same word in the line, and right to left text must keep its joined letters. Use the canvas `direction`.
- `drawCornerName(ctx, text, look, width, height, inset)`: the surah name at the top right of the free area, a little smaller than the Indonesian, readable on any picture.
- `drawDarkening(ctx, look, place, width, height)`: from nothing to full strength towards the top or bottom edge (whichever `place` is nearer to), over a bit more than half the height, without a visible beginning.
All three leave the state of the context as they found it, and must work on `CanvasRenderingContext2D` and `OffscreenCanvasRenderingContext2D`. `inset` holds shares (0..1) of the width and height. They run for every frame of a video, so avoid needless work.

## How it is judged
`node --test drawing.test.ts`, `node_modules/.bin/tsc -p .`, then by eye in the app in 16:9, 9:16, 1:1 and 4:5. Importing the file must not need a browser.
Report: the settings you chose with their units and ranges, and anything I should know to connect it.
