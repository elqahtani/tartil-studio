# Any sample rate to 16 kHz, piece by piece

## Rules of this job
This is an independent rewrite for a web app. Your code must be your own design, made from this page and your general knowledge.
- Stay inside this folder. Do not open, list or search anything outside it: no other folder of this computer, no older version of this app, no other project, no conversation logs or memory files. (`node_modules` here is a link to installed packages; use it only to run `tsc`.)
- Do not use the web, and do not look at or recall a particular existing subtitle or Qur'an recognition project to follow its code. Textbook methods are fine.
- TypeScript that Node 24+ runs directly by removing types: no enums, no parameter properties; imports with `.ts` endings. No new packages.
- Short, readable code; a comment only where the reason is not obvious.
- Do not change the tests or data. You may add tests of your own in a separate file.
- Don't start servers or install anything. Keep scripts to about a minute.

One file, `src/to16k.ts`, for a browser worker that reads sound from a video and feeds a speech recogniser.
```ts
/** Returns a function that takes the next piece of mono sound at `rate` and gives what is ready at 16 kHz. Call it once with `last` to get the remaining end. */
export function to16k(rate: number): (piece: Float32Array, last?: boolean) => Float32Array
```
- Any rate from 8,000 to 192,000, whole numbers, including odd ones such as 44,100 and 11,025. 16,000 passes the sound on unchanged.
- Pieces may have any length, 0 included. How the sound is cut up makes no difference to the result (up to rounding).
- No delay: output sample n belongs to the time n / 16000. The output is as long as the input in seconds, within 20 samples.
- When lowering the rate, what lies above 8 kHz must not come back as false lower tones.
- The returned array belongs to the caller. An hour of sound must not make memory grow; 10 minutes at 44,100 takes under 4 seconds.
Design the filter yourself and say in a comment why you chose its length and cut-off.
Judged by `node --test rate.test.ts` and `node_modules/.bin/tsc -p .`. Report the method, measured accuracy and speed.
