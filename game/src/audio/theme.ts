// The tune of the title, written for MineGeology: sixteen bars in G major at an easy walk, a kalimba melody that
// skips along the pentatonic over broken chords, with a second part that climbs before the first comes back.
// Only the notes are here; sound.ts gives them their voices.

export interface ThemeNote {
  voice: "kalimba" | "strings" | "bass" | "shaker" | "drum";
  /** MIDI number; 0 for the percussion. */
  midi: number;
  /** Length in beats. */
  beats: number;
  level: number;
}

/** An eighth note at 96 beats a minute. */
export const THEME_STEP_S = 60 / 96 / 2;
const STEPS = 8; // eighths to a bar

/** Bass note and broken chord of each bar. */
const CHORDS = {
  G: [43, [55, 59, 62, 67]],
  Em: [40, [55, 59, 64, 67]],
  C: [48, [55, 60, 64, 67]],
  D: [50, [54, 57, 62, 66]],
  Bm: [47, [54, 59, 62, 66]],
  Am: [45, [57, 60, 64, 69]],
} as const;
type Chord = keyof typeof CHORDS;

/** The melody, an eighth to a place: a MIDI number, or 0 for a rest. */
const FIRST: [Chord, number[]][] = [
  ["G", [74, 0, 71, 74, 0, 76, 74, 0]],
  ["Em", [71, 0, 67, 71, 0, 69, 67, 0]],
  ["C", [64, 0, 67, 69, 0, 67, 69, 71]],
  ["D", [69, 0, 0, 0, 0, 66, 69, 0]],
];
const ENDING: [Chord, number[]][] = [
  ["G", [74, 0, 71, 74, 0, 76, 79, 0]],
  ["Em", [76, 0, 74, 71, 0, 69, 67, 0]],
  ["C", [64, 0, 67, 69, 0, 71, 69, 66]],
  ["G", [67, 0, 0, 0, 71, 0, 0, 0]],
];
const CLIMB: [Chord, number[]][] = [
  ["C", [72, 0, 76, 79, 0, 76, 72, 0]],
  ["Bm", [71, 0, 74, 78, 0, 74, 71, 0]],
  ["Am", [69, 0, 72, 76, 0, 74, 72, 71]],
  ["D", [69, 0, 74, 0, 78, 0, 81, 0]],
];
export const THEME_BARS: [Chord, number[]][] = [...FIRST, ...ENDING, ...CLIMB, ...ENDING];
/** Length of the tune, in steps; it then begins again. */
export const THEME_STEPS = THEME_BARS.length * STEPS;

/** The notes that start at step `n`, counted from the beginning; the melody waits two bars at the very start. */
export function themeStep(n: number): ThemeNote[] {
  const intro = 2 * STEPS, s = n % STEPS;
  const at = n < intro ? n : (n - intro) % THEME_STEPS;
  const bar = Math.floor(at / STEPS), [name, melody] = n < intro ? FIRST[0]! : THEME_BARS[bar]!;
  const [bass, chord] = CHORDS[name], out: ThemeNote[] = [];
  if (n >= intro && melody[s]) {
    out.push({ voice: "kalimba", midi: melody[s], beats: 1, level: s % 4 === 0 ? 1 : 0.8 });
    if (bar >= 8 && bar < 12 && s === 0) out.push({ voice: "kalimba", midi: melody[s] - 12, beats: 1, level: 0.5 });
  }
  out.push({ voice: "strings", midi: chord[[0, 2, 1, 3, 2, 1, 3, 2][s]!]!, beats: 1, level: s % 4 === 0 ? 1 : 0.7 });
  if (s === 0) out.push({ voice: "bass", midi: bass, beats: 1.4, level: 1 });
  if (s === 5) out.push({ voice: "bass", midi: bass + 7 > 52 ? bass : bass + 7, beats: 0.8, level: 0.8 });
  if (s % 2 === 1 || s === 4) out.push({ voice: "shaker", midi: 0, beats: 0.5, level: s === 4 ? 0.9 : 0.5 });
  if (s === 0 || (s === 5 && bar % 2 === 1)) out.push({ voice: "drum", midi: 0, beats: 0.5, level: s ? 0.25 : 0.45 });
  return out;
}
