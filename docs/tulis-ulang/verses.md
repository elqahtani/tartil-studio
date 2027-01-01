# Verses: read the Qur'an text, and find which verses a recitation consists of

## Rules of this job
This is an independent rewrite for a web app. Your code must be your own design, made from this page and your general knowledge.
- Stay inside this folder. Do not open, list or search anything outside it: no other folder of this computer, no older version of this app, no other project, no conversation logs or memory files. (`node_modules` here is a link to installed packages; use it only to run `tsc`.)
- Do not use the web, and do not look at or recall a particular existing subtitle or Qur'an recognition project to follow its code. Textbook methods are fine.
- TypeScript that Node 24+ runs directly by removing types: no enums, no parameter properties; imports with `.ts` endings. No new packages.
- Short, readable code; a comment only where the reason is not obvious.
- Do not change the tests or data. You may add tests of your own in a separate file.
- Don't start servers or install anything. Keep scripts to about a minute.

## `src/quran.ts`
- `readQuran(source: string): Quran` reads `data/quran-simple.txt` (Tanzil; lines `surah|ayah|text`, then a notice starting with `#`).
  `Quran` has at least:
  - `verses: { surah: number; ayah: number; text: string; first: number; count: number }[]` in order of the text. In the file, ayah 1 of every surah except 1 and 9 begins with the four words of the basmalah; here those become a verse of their own with `ayah: 0`, just before ayah 1. `first` is the place of its first word in `words`, `count` how many words it has.
  - `words: string[]`: every word, separated by spaces in the file, exactly as written.
  Anything else the matcher needs is yours to add, in whatever form you like.
- `comparable(word: string): string`: a word without vowel signs and with spelling variants evened out, in Arabic letters, so that the same word written in the simple and in the Uthmani spelling comes out as nearly alike as is practical. A build script uses it.
- `type Madinah = Map<string, { text: string; at: number }[]>` and `readMadinah(source): Madinah` reads `data/quran-madinah.txt`: `surah|ayah|text|indexes`. Key `"surah:ayah"`; `text` is split at ordinary spaces only (a no-break space stays inside a word); `at` is the matching number of the comma-separated indexes, or simply the position of the word where that field is missing. Lines with `#` are notices.
- `readTranslation(csv): Map<string, string>` reads QuranEnc files (`data/id-kemenag.csv`, `data/en-saheeh.csv`): `id,sura,aya,"translation","footnotes"`, quotes doubled inside, values may run over several lines, some files lack the last column, and there are notice and header lines to pass over. Key `"surah:ayah"`; footnote marks such as `[12]` are removed, ends trimmed, nothing else is changed.

## `src/match.ts`
```ts
import type { HeardWord } from "./heard.ts"; // given
export interface Segment { verse: number /* index in quran.verses */; start: number; end: number /* seconds, from the words heard */;
  confidence: number /* 0..1 */; fromWord: number; toWord: number /* the part of the verse that was recited, toWord exclusive; 0 and count when whole */;
  times: ([number, number] | null)[] /* for each word of the verse (length = count): when it was said, null if not heard */ }
export function matchRecitation(q: Quran, heard: HeardWord[], onlySurah?: number): Segment[]
```
`heard` is what a speech recogniser wrote, with times: Arabic without vowel signs, in everyday spelling, with mistakes. Return one segment each time a verse is recited, in order of time. What happens in practice:
- Words are misheard as similar-sounding ones, left out, added, run together or split in two.
- The recording may begin and end anywhere, hold verses from several surahs, jump, and repeat a verse (that gives two segments) or go back a few words within one (that stays one segment).
- The letters that open some surahs (such as الم or كهيعص) are recited by their names and heard as one or several words: "الف لام ميم".
- Before or between verses people say things that are no verse: the isti'adzah, takbir, amin, greetings, or ordinary Arabic speech. They give no segment, even where they share words with a verse. A basmalah that opens a surah does give its `ayah: 0` (in surah 1 it is ayah 1).
- Many verses and phrases occur in several places; what is around them decides.
- A verse of which only a part was recited gives that part; a word in the middle that wasn't heard doesn't split the verse.
- `onlySurah`: look only in this surah. Nothing recognisable: an empty list.

It runs in a browser worker, again and again while a recording is being listened to, so speed counts; the whole Qur'an has about 78,000 words.

## How it is judged
- `node --test verses.test.ts`
- `node score.ts`: real recordings (with known answers), garbled passages, all of Al-Baqarah. `SHOW=1` lists the misses. `node score.ts cases/garbled.json` scores one file; run the files side by side.
- Needed: recordings 11 of 11; garbled at least 159 of 160; Al-Baqarah exact. Speed: recordings on average under 200 ms, garbled passages on average under 500 ms, Al-Baqarah under 30 s (well under 10 s would be a real gain), memory under 600 MB. I also have cases you don't see (other passages, verses said twice, 10% of the words missing, stray words in between, isti'adzah first), so solve the problem in general and do not tune to the cases.
- `node_modules/.bin/tsc -p .` is clean.

Report: the method in a few sentences, the scores, and what it does badly.
