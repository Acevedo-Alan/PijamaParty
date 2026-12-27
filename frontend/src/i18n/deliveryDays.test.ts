import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DELIVERY_DAYS, DELIVERY_SINCE, es } from './es.ts';

/** T-E7-136: the emails are written by the backend, so a test keeps their delivery times equal to the store's. */
describe('the delivery times', () => {
  it('given the confirmation email, when read, then it promises the times of the store and says since when', () => {
    const emailTexts = readFileSync('../backend/src/main/resources/messages.properties', 'utf8');
    expect(emailTexts).toContain(`delivery.santa-fe=Correo Argentino · ${DELIVERY_DAYS.santaFe}, ${DELIVERY_SINCE}`);
    expect(emailTexts).toContain(`delivery.elsewhere=Correo Argentino · ${DELIVERY_DAYS.elsewhere}, ${DELIVERY_SINCE}`);
  });

  it('given the product page and the FAQ, when they tell the withdrawal term, then they count it alike', () => {
    expect(es.faq.returns.withdrawal).toContain(es.product.returnsText);
    expect(es.product.returnsText).toContain('desde que recibís el producto o desde la compra, lo que ocurra último');
  });
});
