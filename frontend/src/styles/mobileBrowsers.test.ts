import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import { HERO_SLIDES } from '../features/catalog/homeContent.ts';
import productDetail from '../features/catalog/productDetail.css?raw';
import base from './base.css?raw';

const flat = (css: string) => css.replace(/\s+/g, ' ');

describe('the store on phones (T-E7-110)', () => {
  it('given any open dialog, when it shows, then the page behind it does not scroll', () => {
    expect(flat(base)).toContain('html:has(dialog[open]) { overflow: hidden; }');
  });

  it('given the quantity of the product page, when it is tapped on an iPhone, then its 16 px keep the page from zooming', () => {
    const rule = /\.quantity-control input \{[^}]*\}/.exec(flat(productDetail))?.[0];
    expect(rule).toContain('font-size: var(--text-base);');
  });

  it('given a phone, when the carousel loads its photos, then no portrait file is wider than 896 px', () => {
    const widths = HERO_SLIDES.flatMap(({ photo }) =>
      [...(photo?.srcSet ?? '').matchAll(/ (\d+)w/g)].map((match) => Number(match[1])),
    );
    expect(widths.length).toBeGreaterThanOrEqual(HERO_SLIDES.length);
    expect(Math.max(...widths)).toBe(896);
  });

  it('given the page, when a browser looks for its icons, then every file it names exists', () => {
    const icons = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="\/([^"]+)"/g)].map((match) => match[1] ?? '');
    expect(icons).toHaveLength(3);
    for (const icon of icons) {
      expect(existsSync(resolve(import.meta.dirname, '../../public', icon)), icon).toBe(true);
    }
  });
});
