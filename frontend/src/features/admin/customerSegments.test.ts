import { describe, expect, it } from 'vitest';
import { initialsOf } from './customerSegments.ts';
import { shortcutStart } from './storeDates.ts';

describe('the groups and dates of "Clientes" (T-E8-44)', () => {
  it('given a day, when a date shortcut is worked out, then it starts on this Monday, the 1st or three months back in store time', () => {
    // Sunday 1 March 2026, 01:00 UTC on the 2nd: still the 1st in Argentina.
    const now = new Date('2026-03-02T01:00:00Z');
    expect(shortcutStart('WEEK', now)).toBe('2026-02-23');
    expect(shortcutStart('MONTH', now)).toBe('2026-03-01');
    expect(shortcutStart('QUARTER', now)).toBe('2025-12-01');
    // 30 November has no February 30th behind it.
    expect(shortcutStart('QUARTER', new Date('2026-05-31T15:00:00Z'))).toBe('2026-02-28');
  });

  it('given a name, when its initials are taken, then they are the first and last words\'', () => {
    expect(initialsOf('Ana María Gómez')).toBe('AG');
    expect(initialsOf(' Ana ')).toBe('A');
    expect(initialsOf('')).toBe('');
  });
});
