import { describe, expect, it } from 'vitest';

const stylesheets = import.meta.glob<string>('../**/*.css', { query: '?raw', import: 'default', eager: true });

/** D-16 (T-E8-25): only transform and opacity move. `visibility` rides along to hide a panel after it fades. */
const ALLOWED = new Set([
  'transform',
  'opacity',
  'scale',
  'visibility',
  'none',
  // The tick that draws itself in the add button (E7 "Motion", T-E7-41): an 18 px SVG stroke, named in the use case.
  'stroke-dashoffset',
]);
/** Hover and focus colors are simple effects that stay in CSS (D-16): they repaint, they never move a layout. */
const COLORS = new Set(['color', 'text-decoration-color']);
/** An exception: the collapsible section grows its row, which no transform can do. */
const EXCEPTIONS = new Set(['../components/Collapsible.css']);
/** The other exception: a help answer unfolds by its height where the browser can (Chromium from 131). */
const PROPERTY_EXCEPTIONS = new Map([['../components/Foldout.css', new Set(['block-size', 'content-visibility'])]]);

describe('stylesheets (D-16, T-E8-25)', () => {
  it('given every stylesheet, when its transitions are read, then each one moves only transform or opacity', () => {
    const offenders: string[] = [];
    for (const [file, css] of Object.entries(stylesheets)) {
      if (EXCEPTIONS.has(file)) {
        continue;
      }
      for (const [, value] of css.matchAll(/(?<![\w-])transition:\s*([^;]+);/g)) {
        for (const part of (value ?? '').split(/,(?![^()]*\))/)) {
          const property = part.trim().split(/\s+/)[0] ?? '';
          const allowed =
            ALLOWED.has(property) || COLORS.has(property) || PROPERTY_EXCEPTIONS.get(file)?.has(property) === true;
          if (!allowed) {
            offenders.push(`${file}: ${property}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('given every stylesheet, when read, then no replacement placeholder was left in a declaration (T-E8-25)', () => {
    const broken = Object.entries(stylesheets)
      .filter(([, css]) => /\$\d/.test(css))
      .map(([file]) => file);
    expect(broken).toEqual([]);
  });
});
