import { describe, expect, it } from 'vitest';
import tokens from './tokens.css?raw';

/**
 * T-E7-89: the store's stylesheets, apart from the back office (Tailwind, D-E8-12) and the drawings (the chibi, the
 * night loader, the sakura petals and the add button's progress), whose lengths are geometry, not layout.
 */
const sheets = import.meta.glob<string>(
  [
    '../**/*.css',
    '!../features/admin/**',
    '!../components/chibi/**',
    '!../features/account/authChibi.css',
    '!../components/nightLoader.css',
    '!../features/catalog/sakura.css',
    '!../components/ButtonProgress.css',
    '!./tokens.css',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const SPACING = /(?:^|[;{\s])((?:padding|margin)(?:-[a-z-]+)?|gap|row-gap|column-gap)\s*:\s*([^;{}]+);([^\n]*)/g;
const FONT_SIZE = /(?:^|[;{\s])font-size\s*:\s*([^;{}]+);([^\n]*)/g;

/** The px lengths of a value outside calc(), clamp(), min(), max() and env(), which derive from other sizes. */
function bareLengths(value: string): number[] {
  let depth = 0;
  let flat = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (depth === 0) flat += ch;
    if (ch === ')') depth--;
  }
  return [...flat.matchAll(/(?:^|[\s,])(-?\d+(?:\.\d+)?)px\b/g)].map((match) => Number(match[1]));
}

/** Each declaration of these properties, with the file it is in and whether it is marked as a drawing. */
function declarations(pattern: RegExp) {
  return Object.entries(sheets).flatMap(([path, css]) =>
    [...css.matchAll(pattern)].map((match) => {
      const groups = match.slice(1);
      const rest = groups.at(-1) ?? '';
      const property = groups.length === 3 ? (groups[0] ?? '') : 'font-size';
      return { path, property, value: groups.at(-2) ?? '', drawing: rest.includes('/* drawing */') };
    }),
  );
}

describe('one type and spacing scale for the store (T-E7-89)', () => {
  it('given the store\'s stylesheets, when read, then there are some to check', () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(20);
    // The patterns find what they look for, so the checks below are not empty passes.
    expect(declarations(FONT_SIZE).length).toBeGreaterThan(150);
    expect(declarations(SPACING).length).toBeGreaterThan(500);
    expect(bareLengths('0 10px calc(88px + 2px)')).toEqual([10]);
  });

  it('given every font size of the store, when read, then each is a step of the type scale or a display clamp()', () => {
    const handWritten = declarations(FONT_SIZE)
      .filter((each) => !each.drawing && bareLengths(each.value).length > 0)
      .map((each) => `${each.path}: font-size: ${each.value}`);
    expect(handWritten).toEqual([]);
  });

  it('given every padding, margin and gap of the store, when read, then each length is a step of the spacing scale or a hairline of 1 to 3 px', () => {
    const handWritten = declarations(SPACING)
      .filter((each) => !each.drawing && bareLengths(each.value).some((px) => Math.abs(px) > 3))
      .map((each) => `${each.path}: ${each.property}: ${each.value}`);
    expect(handWritten).toEqual([]);
  });

  it('given the scale tokens the stylesheets use, when read, then tokens.css defines each of them', () => {
    const defined = new Set([...tokens.matchAll(/(--(?:text|space)-[\w]+):/g)].map((match) => match[1]));
    const used = new Set(Object.values(sheets).flatMap((css) => [...css.matchAll(/var\((--(?:text|space)-[\w]+)\)/g)].map((match) => match[1])));
    expect([...used].filter((token) => !defined.has(token))).toEqual([]);
  });

  it('given the spacing scale, when read, then each step is its name times 4 px, and the type scale climbs', () => {
    for (const [, step, px] of tokens.matchAll(/--space-(\d+): (\d+)px;/g)) {
      expect(Number(px)).toBe(Number(step) * 4);
    }
    const sizes = [...tokens.matchAll(/--text-[\w]+: (\d+)px;/g)].map((match) => Number(match[1]));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes).toHaveLength(9);
  });
});
