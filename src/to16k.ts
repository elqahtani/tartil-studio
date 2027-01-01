const TARGET = 16000;

// Filter: a sinc under a Kaiser window, measured in samples of the slower of the two rates.
// Cut-off: when lowering the rate, everything folding could turn into a false tone lies above
// 8 kHz, so the stop band must begin there (0.5). Speech has little above 7 kHz, so 7-8 kHz is
// given up for the slope, whose middle, the cut-off, is 7.5 kHz (0.46875).
// Length: Kaiser's rule for 70 dB of damping over a slope of 1/16 asks for about 69 samples,
// so 35 on each side. A steeper slope would cost time in proportion and add nothing for speech.
const CUTOFF = 7.5 / 16;
const REACH = 35;
const BETA = 0.1102 * (70 - 8.7);

// More positions between two input samples than this are mixed from the two nearest rows;
// at this spacing the mixing error is near -118 dB, and odd rates need no huge table.
const MAX_ROWS = 1024;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function bessel0(x: number): number {
  let sum = 1;
  for (let k = 1, term = 1; term > sum * 1e-12; k++) sum += term *= (x / (2 * k)) ** 2;
  return sum;
}

function filterAt(t: number): number {
  if (Math.abs(t) >= REACH) return 0;
  const angle = 2 * Math.PI * CUTOFF * t;
  return (angle ? Math.sin(angle) / angle : 1) * bessel0(BETA * Math.sqrt(1 - (t / REACH) ** 2));
}

/** Row r holds the weights for an output lying r / count of the way from input sample half - 1 to half. */
function makeRows(count: number, half: number, scale: number): Float64Array[] {
  return Array.from({ length: count + 1 }, (_, r) => {
    const row = Float64Array.from({ length: 2 * half }, (_, k) => filterAt((k - half + 1 - r / count) * scale));
    const sum = row.reduce((a, b) => a + b);
    return row.map((v) => v / sum);
  });
}

function weigh(sound: Float32Array, from: number, row: Float64Array): number {
  // Four separate sums let the processor work on them side by side.
  let a = 0, b = 0, c = 0, d = 0, k = 0;
  for (; k + 3 < row.length; k += 4) {
    a += sound[from + k] * row[k];
    b += sound[from + k + 1] * row[k + 1];
    c += sound[from + k + 2] * row[k + 2];
    d += sound[from + k + 3] * row[k + 3];
  }
  for (; k < row.length; k++) a += sound[from + k] * row[k];
  return a + b + c + d;
}

/** Returns a function that takes the next piece of mono sound at `rate` and gives what is ready at 16 kHz. Call it once with `last` to get the remaining end. */
export function to16k(rate: number): (piece: Float32Array, last?: boolean) => Float32Array {
  if (!Number.isInteger(rate) || rate <= 0) throw new RangeError(`Bad sample rate: ${rate}`);
  if (rate === TARGET) return (piece) => piece.slice();

  // One output sample is up / down input samples; whole numbers, so nothing drifts over hours.
  const shared = gcd(rate, TARGET);
  const up = rate / shared, down = TARGET / shared;
  const scale = Math.min(1, TARGET / rate);
  const half = Math.ceil(REACH / scale);
  const rowCount = Math.min(down, MAX_ROWS);
  const rows = makeRows(rowCount, half, scale);

  // Silence before the start puts the middle of the first window on input sample 0: no delay.
  let kept = new Float32Array(half - 1);
  let part = 0; // the next output lies part / down after the middle of the window at kept[0]

  return (piece, last = false) => {
    const sound = new Float32Array(kept.length + piece.length + (last ? half : 0));
    sound.set(kept);
    sound.set(piece, kept.length);

    const windows = Math.max(0, sound.length - 2 * half + 1);
    const out = new Float32Array(Math.max(0, Math.ceil((windows * down - part) / up)));
    let from = 0;
    for (let n = 0; n < out.length; n++) {
      const place = (part * rowCount) / down;
      const r = Math.floor(place), mix = place - r;
      const value = weigh(sound, from, rows[r]);
      out[n] = mix ? value + mix * (weigh(sound, from, rows[r + 1]) - value) : value;
      part += up;
      from += Math.floor(part / down);
      part %= down;
    }
    kept = sound.slice(from);
    return out;
  };
}
