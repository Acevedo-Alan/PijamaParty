/**
 * T-E3-43: Caddy runs the HTML of the build through its templates (deploy/caddy/Caddyfile) to write the nonce of each
 * response, so anything else between `{{` and `}}` would run on the server too, or break every page. The build stops if
 * an HTML file of its folder, whichever put it there, has more than that one placeholder.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** As index.html writes it; Caddy changes it for the nonce. */
export const NONCE_PLACEHOLDER = '{{placeholder `http.request.uuid`}}';

/** Whether an HTML file has template marks that are not the nonce's. */
export function hasOtherTemplates(html: string): boolean {
  return /\{\{|\}\}/.test(html.replace(NONCE_PLACEHOLDER, ''));
}

/** Throws, naming the files, if an HTML file of the folder has template marks besides the nonce's. */
export function checkHtmlTemplates(folder: string): void {
  const wrong = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.html?$/i.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => hasOtherTemplates(readFileSync(file, 'utf8')))
    .map((file) => relative(folder, file));
  if (wrong.length > 0) {
    throw new Error(`"{{" or "}}" outside the nonce's placeholder, which Caddy would run as a template: ${wrong.join(', ')}`);
  }
}
