import { describe, expect, it } from 'vitest';
import { contrast, resolve, token } from '../test/designTokens.ts';
import { duration, ease } from './motion.ts';

describe('design tokens', () => {
  it('given the prototype, when reading the tokens, then they keep its names and values', () => {
    expect({
      bg: token('bg'), surface: token('surface'), ink: token('ink'), 'ink-soft': token('ink-soft'),
      peach: token('peach'), 'peach-soft': token('peach-soft'), rose: token('rose'), 'rose-soft': token('rose-soft'),
      accent: token('accent'), 'accent-hover': token('accent-hover'), 'accent-soft': token('accent-soft'),
      line: token('line'), danger: token('danger'),
      'radius-s': token('radius-s'), 'radius-m': token('radius-m'), maxw: token('maxw'),
    }).toEqual({
      bg: '#fff8f0', surface: '#ffffff', ink: '#4a3a3a', 'ink-soft': '#7a6a66',
      peach: '#ffd9c7', 'peach-soft': '#ffede3', rose: '#f7c6cf', 'rose-soft': '#fce4e8',
      accent: '#c2506a', 'accent-hover': '#a83f57', 'accent-soft': '#fce4e8',
      line: '#f0dcd0', danger: '#b84332',
      'radius-s': '12px', 'radius-m': '16px', maxw: '1180px',
    });
    expect(token('ff-body')).toContain('Inter');
    expect(token('ff-display')).toContain('Inter');
  });

  it('given small text and links, when drawn on the store backgrounds, then they reach WCAG AA 4.5:1', () => {
    for (const background of ['bg', 'surface', 'rose-soft', 'peach-soft']) {
      expect(contrast(resolve('accent-text'), resolve(background))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(resolve('ink'), resolve(background))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(resolve('ink-soft'), resolve('bg'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolve('field-edge'), resolve('surface'))).toBeGreaterThanOrEqual(3);
    expect(contrast(resolve('sand-ink'), resolve('sand'))).toBeGreaterThanOrEqual(4.5);
    // The orders (T-E7-147): the confirmed badge, its check on the solid sage, and the text of a closed card.
    expect(contrast(resolve('sage-ink'), resolve('sage-bg'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', resolve('sage-ink'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolve('ink-soft'), resolve('card-closed'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolve('accent-text'), resolve('card-closed'))).toBeGreaterThanOrEqual(4.5);
    // The grid card's paper (T-E7-129): the name, "Desde" (and a sold-out one's price) and the bordó price.
    for (const text of ['ink', 'ink-soft', 'accent-text']) {
      expect(contrast(resolve(text), resolve('card-paper'))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast('#ffffff', resolve('accent'))).toBeGreaterThanOrEqual(4.5);
  });

  it('given a text link, when its line is drawn, then it reaches 3:1 on the page and on a white card (T-E7-124)', () => {
    for (const background of ['bg', 'surface']) {
      expect(contrast(resolve('link-line'), resolve(background))).toBeGreaterThanOrEqual(3);
    }
  });

  it('given form controls, when their border is drawn, then it reaches the 3:1 WCAG asks for UI components', () => {
    for (const background of ['bg', 'surface', 'peach-soft']) {
      expect(contrast(resolve('line-strong'), resolve(background))).toBeGreaterThanOrEqual(3);
    }
  });

  it('given the prototype accent, when used as small text on the cream background, then it would fail AA', () => {
    // The reason --accent-text exists: keep it documented by a test.
    expect(contrast(resolve('accent'), resolve('bg'))).toBeLessThan(4.5);
  });

  it('given the back office status tones and planes, when their text is drawn on them, then it reaches 4.5:1', () => {
    // D-E8-12: badges, the "to do" levels and the side menu (T-E8-14 moved these colors into tokens.css).
    const pairs: [string, string][] = [
      ['warning', 'warning-bg'],
      ['success', 'success-bg'],
      ['state-good', 'state-good-bg'],
      ['state-wait', 'state-wait-bg'],
      ['danger-strong', 'danger-bg'],
      ['state-off', 'state-off-bg'],
      ['admin-ink-soft', 'admin-page'],
      ['admin-ink-soft', 'admin-muted'],
      ['admin-ink-soft', 'rose-soft'],
      ['accent-text', 'admin-page'],
      ['info', 'info-bg'],
      ['danger-strong', 'danger-bg'],
      ['ink-soft', 'admin-muted'],
      ['ink-soft', 'admin-side'],
      ['accent-text', 'admin-muted'],
    ];
    for (const [text, background] of pairs) {
      expect(contrast(resolve(text), resolve(background)), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(resolve('line-strong'), resolve('admin-muted'))).toBeGreaterThanOrEqual(3);
  });
});

describe('motion tokens (D-16)', () => {
  it('given the E7 motion section, when reading the CSS tokens, then they keep its durations and easings', () => {
    expect({
      fast: token('dur-fast'), base: token('dur-base'), panel: token('dur-panel'), slow: token('dur-slow'),
      entrance: token('dur-entrance'),
      out: token('ease-out'), standard: token('ease-standard'), pop: token('ease-pop'),
    }).toEqual({
      fast: '120ms', base: '240ms', panel: '320ms', slow: '450ms', entrance: '700ms',
      out: 'cubic-bezier(0.2, 0.7, 0.2, 1)', standard: 'cubic-bezier(0.4, 0, 0.2, 1)',
      pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    });
  });

  it('given motion.ts, when compared with the CSS tokens, then every duration and easing agrees', () => {
    for (const [name, seconds] of Object.entries(duration)) {
      expect(token(`dur-${name}`), name).toBe(`${String(Math.round(seconds * 1000))}ms`);
    }
    for (const [name, points] of Object.entries(ease)) {
      expect(token(`ease-${name}`), name).toBe(`cubic-bezier(${points.join(', ')})`);
    }
  });

  it('given the motion rules, when reading the durations, then they stay between 120 and 450 ms but the entrance', () => {
    const { entrance, ...rest } = duration;
    for (const seconds of Object.values(rest)) {
      expect(seconds).toBeGreaterThanOrEqual(0.12);
      expect(seconds).toBeLessThanOrEqual(0.45);
    }
    expect(entrance).toBeLessThanOrEqual(0.7);
  });
});
