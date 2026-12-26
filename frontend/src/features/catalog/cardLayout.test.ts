import { describe, expect, it } from 'vitest';
import raw from './catalog.css?raw';
import frame from './cardFrame.css?raw';

const css = raw.replace(/\r\n/g, '\n');

/** The declarations of the top-level rule written exactly with this selector. */
function rule(selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) {
    throw new Error(`Missing rule ${selector}`);
  }
  return css.slice(start, css.indexOf('}', start));
}

describe('the grid card (T-E7-71)', () => {
  it('given the swatches and the sizes, when they do not fit, then the row stays one line and only the sizes are cut', () => {
    expect(rule('.card-meta')).toContain('flex-wrap: nowrap');
    expect(rule('.card-meta .swatches-mini')).toContain('flex: none');
    expect(rule('.card-sizes')).toMatch(/min-width: 0;[\s\S]*overflow: hidden;[\s\S]*text-overflow: ellipsis;/);
  });

  it('given cards of a row with names of one and two lines, when shown, then each price sits at its card\'s bottom', () => {
    expect(rule('.card')).toContain('flex-direction: column');
    expect(rule('.card .price')).toContain('margin-top: auto');
  });
});

describe('the embroidered card (T-E7-129)', () => {
  const styles = frame.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

  it('given hundreds of cards, when the styles are read, then nothing filters or blends, and only opacity has a transition', () => {
    expect(styles).not.toMatch(/filter:|mix-blend-mode/);
    const transitions = [...styles.matchAll(/transition: ([^;]+);/g)].map(([, value]) => value);
    expect(transitions).toEqual(['opacity var(--dur-base) var(--ease-out)', 'none']);
  });

  it('given a short name, when shown, then it keeps the room of two lines, three on a phone, and its placeholder is as tall', () => {
    expect(styles).toMatch(/--card-name-lines: 3;[\s\S]*@media \(min-width: 640px\)[\s\S]*--card-name-lines: 2;/);
    expect(styles).toMatch(/\.card\.framed \.card-title \{[^}]*min-height: calc\(var\(--card-name-line\) \* var\(--card-name-lines\)\);/);
    expect(styles).toMatch(/\.skeleton-text \{\s*height: calc\(var\(--card-name-line\) \* var\(--card-name-lines\)\);/);
  });

  it('given a phone, when a card shows, then the corner scrolls are not drawn', () => {
    expect(styles).toMatch(/\n\.card-corners \{\s*display: none;/);
    expect(styles).toMatch(/@media \(min-width: 1024px\) \{\s*\.card-corners \{[^}]*display: block;/);
  });
});
