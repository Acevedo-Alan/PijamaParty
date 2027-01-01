/** A UUID, as Caddy writes it; in development, without Caddy, the tag keeps its template and there is no policy. */
const NONCE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * T-E3-43: the nonce of this page's content security policy, which Caddy writes in index.html (deploy/caddy/Caddyfile).
 * Read from the property: browsers hide it from the attribute, so no other content of the page can take it out.
 */
export function cspNonce(): string | undefined {
  const nonce = document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')?.nonce ?? '';
  return NONCE.test(nonce) ? nonce : undefined;
}
