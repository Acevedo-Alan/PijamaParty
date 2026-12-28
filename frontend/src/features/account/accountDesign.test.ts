import { describe, expect, it } from 'vitest';
import raw from './account.css?raw';
import area from './AccountArea.tsx?raw';
import chibi from './authChibi.css?raw';
import header from '../search/search.css?raw';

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

  it('given the account, when its navigation shows, then it is tabs over one faint line, the current one underlined, and no pills (T-E7-147)', () => {
    expect(rule('.account-nav-links')).toContain('border-bottom: 1px solid var(--line)');
    expect(rule('.account-nav-link')).toContain('border: 0');
    expect(rule(".account-nav-link[aria-current='page']::after")).toContain('background: var(--accent-text)');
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

describe('the sign-in and the ticker, touched up (T-E7-131)', () => {
  it('given a phone, when the sky shows, then the store sign is hidden: the header has the logo; from 860 px it is back', () => {
    const [phone = '', wide = ''] = chibi.split('@media (min-width: 860px)');
    expect(phone).toMatch(/\.auth-logo \{\s*display: none;/);
    expect(wide).toMatch(/\.auth-stage \.auth-logo \{[^}]*display: block;/);
  });

  it('given the fields of the account sheets, when they rest, then their edge is the 3:1 rose', () => {
    expect(css).toMatch(/\.account-form \.auth-field input \{\s*border-color: var\(--field-edge\);/);
  });

  it('given the ticker, when it runs, then it fades at both ends and its pause takes a 44 px touch in the 36 px bar', () => {
    expect(header).toMatch(/\.announce-viewport::before,\s*\.announce-viewport::after \{[^}]*linear-gradient\(90deg, var\(--rose\) 15%, transparent\)/);
    expect(header).toMatch(/\.announce-toggle \{[^}]*width: 44px;\s*height: 36px;/);
    expect(header).toMatch(/\.announce-toggle::after \{[^}]*inset: 0 0 calc\(var\(--space-2\) \* -1\);/);
  });
});
