import { describe, expect, it } from 'vitest';
import { sizeText } from './sizeText.ts';

describe('the text of a size (UC-03, T-E7-139)', () => {
  it.each([
    ['Único', 'Talle único'],
    ['UNICO', 'Talle único'],
    ['Infantil/Adulto', 'Talle único · Chicos y grandes'],
    ['2', 'Talle 2'],
    ['xl', 'Talle XL'],
    ['S/M', 'Talle S/M'],
    ['3/4', 'Talle 3/4'],
  ])('given the size "%s", when it shows, then it reads "%s"', (size, text) => {
    expect(sizeText(size)).toBe(text);
  });
});
