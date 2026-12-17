import { createServer } from 'node:http';
import { CLOCK_CONTROL_URL } from '../stubs/settings.ts';

/**
 * The stack of load-limits/compose.yml is the production one: it has no adjustable clock, and e2e/tests/admin.setup.ts
 * resets it first. This answers that one call, so the same setup signs the administrator in.
 */
const { port } = new URL(CLOCK_CONTROL_URL);
createServer((_request, response) => {
  response.statusCode = 200;
  response.end('ok');
}).listen(Number(port), '127.0.0.1');
