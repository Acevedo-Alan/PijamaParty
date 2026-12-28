/** Guide lines of a chart, the base apart (T-E8-43). */
const LINES = 3;
/** Round steps, in each power of ten. */
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
/** The smallest step, $ 100: a guide line never shows cents. */
const SMALLEST = 10_000;

/** The chart's top and its three guide lines, in cents: round amounts, the highest at or above the tallest bar. */
export function scaleOf(highestCents: number): { top: number; lines: number[] } {
  const needed = Math.max(SMALLEST, highestCents / LINES);
  const power = 10 ** Math.floor(Math.log10(needed));
  const step = Math.round((STEPS.find((candidate) => candidate * power >= needed) ?? 10) * power);
  return { top: step * LINES, lines: Array.from({ length: LINES }, (_, index) => step * (index + 1)) };
}
