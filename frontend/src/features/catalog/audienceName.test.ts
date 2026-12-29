import { describe, expect, it } from 'vitest';
import raw from './audienceName.css?raw';
import main from '../../main.tsx?raw';

const css = raw.replace(/\r\n/g, '\n');

describe('the names of "Elegí para quién" (T-E6-35)', () => {
  it('given the handwriting not here yet, when a name shows, then it uses the Fraunces the home page already has', () => {
    const rule = css.slice(css.indexOf('\n.audience-name {'), css.indexOf('}', css.indexOf('\n.audience-name {')));
    expect(rule).toContain('font-weight: 600');
    expect(rule).toContain('font-synthesis: none');
    expect(main).toContain('fraunces/latin-600.css');
    expect(css).toContain('font-display: swap');
  });
});
