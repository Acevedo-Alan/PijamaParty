import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkHtmlTemplates, NONCE_PLACEHOLDER } from './htmlTemplates.ts';

const PAGE = `<html><head><meta property="csp-nonce" nonce="${NONCE_PLACEHOLDER}" /></head></html>`;

describe('the templates of the built HTML (T-E3-43)', () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'html-templates-'));
    writeFileSync(join(folder, 'index.html'), PAGE);
  });

  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  it('given only the placeholder of the nonce, when the build is checked, then it passes', () => {
    writeFileSync(join(folder, 'app.js'), 'const style = {{ color: 1 }};');

    expect(() => {
      checkHtmlTemplates(folder);
    }).not.toThrow();
  });

  it.each([
    ['another template', '{{env "HOME"}}'],
    ['an opening mark alone', '{{'],
    ['a closing mark alone', '}}'],
    ['the placeholder of the nonce twice', NONCE_PLACEHOLDER],
  ])('given %s in any HTML file, when the build is checked, then it stops and names the file', (_what, extra) => {
    mkdirSync(join(folder, 'help'));
    writeFileSync(join(folder, 'help', 'page.html'), `${PAGE}${extra}`);

    expect(() => {
      checkHtmlTemplates(folder);
    }).toThrow(/help.page\.html/);
  });

  it('given the index.html of the store, then it has the placeholder Caddy changes, and nothing else', () => {
    const index = readFileSync(resolve(import.meta.dirname, '..', 'index.html'), 'utf8');

    expect(index).toContain(`<meta property="csp-nonce" nonce="${NONCE_PLACEHOLDER}" />`);
    writeFileSync(join(folder, 'index.html'), index);
    expect(() => {
      checkHtmlTemplates(folder);
    }).not.toThrow();
  });
});
