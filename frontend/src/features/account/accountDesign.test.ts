import { describe, expect, it } from 'vitest';
import raw from './account.css?raw';
import area from './AccountArea.tsx?raw';

/** Every source file of the store outside the account, to check what they import. */
const others = import.meta.glob<string>(['../../**/*.{ts,tsx,css}', '!./**', '!../../**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const css = raw.replace(/\r\n/g, '\n');

/** The declarations of every top-level rule written exactly with this selector. */
function rule(selector: string): string {
  const bodies = css
    .split(`\n${selector} {`)
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf('}')));
  if (bodies.length === 0) {
    throw new Error(`Missing rule ${selector}`);
  }
  return bodies.join('\n');
}

describe('the account redesign (T-E7-63)', () => {
  it('given the account, when it shows, then it speaks the store\'s type: Inter, and its page titles in Fraunces (T-E7-89)', () => {
    expect(area).not.toContain('@fontsource');
    expect(css).not.toContain('--ff-account');
    expect(rule('.account-area .account-page h1')).toContain('font-family: var(--ff-editorial)');
  });

  it('given every source of the store, when read, then none brings Poppins or Open Sans: two families only (T-E7-89)', () => {
    expect(Object.keys(others).length).toBeGreaterThan(20);
    for (const [path, source] of Object.entries({ ...others, 'AccountArea.tsx': area })) {
      expect(source, path).not.toMatch(/@fontsource\/(poppins|open-sans)|--ff-sizes|--ff-account/);
    }
  });

  it('given the account, when its navigation shows, then the pills have a thin solid edge and no stitching (T-E7-68)', () => {
    expect(rule('.account-nav-link')).toContain('border: 1px solid var(--line)');
    expect(css).not.toContain('.account-nav-link::after');
  });

  it('given a signed-in header, when it shows, then the initials are a rose circle in the icon\'s place, without the dot (T-E7-72)', () => {
    expect(rule('.account-icon-initials')).toContain('background: var(--rose-soft)');
    expect(rule('.account-icon-initials')).toContain('color: var(--accent-text)');
    expect(rule('.account-icon[data-initials]::after')).toContain('display: none');
    expect(rule('.account-icon[data-leaving] .account-icon-initials')).toContain('opacity: 0');
  });

  it('given the section titles, when they show, then they are in the serif of the product page, not in grey capitals (T-E7-127)', () => {
    expect(rule('.group-caption')).toContain('font-family: var(--ff-editorial)');
    expect(rule('.group-caption')).not.toContain('uppercase');
  });
});
