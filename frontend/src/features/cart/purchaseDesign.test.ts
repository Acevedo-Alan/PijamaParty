import { describe, expect, it } from 'vitest';
import rawCheckout from '../checkout/checkout.css?raw';
import rawCart from './cart.css?raw';

const cart = rawCart.replace(/\r\n/g, '\n');
const checkout = rawCheckout.replace(/\r\n/g, '\n');

describe('the embroidered cart and checkout (T-E7-132, T-E7-133)', () => {
  it('given a phone, when the cart opens, then it takes the whole width', () => {
    expect(cart).toMatch(/@media \(max-width: 639px\) \{\s*\.cart-panel \{\s*width: 100vw;/);
  });

  it('given the cart\'s header and items, when they show, then the panel adds no kaomoji', () => {
    expect(cart).toMatch(/\.cart-panel \[data-kaomoji\]::after \{\s*content: none;/);
  });

  it('given a phone, when a step shows, then its bar is fixed at the bottom and the footer leaves it room', () => {
    const phone = checkout.slice(checkout.lastIndexOf('@media (max-width: 899px)'));
    expect(phone).toMatch(/\.checkout-bar \{\s*position: fixed;/);
    expect(phone).toMatch(/body:has\(\.checkout-bar\) \.site-footer \{\s*padding-bottom: calc\(104px/);
    expect(phone).toMatch(/\.checkout-summary-panel \{\s*display: none;/);
  });

  it('given a field that takes the focus, when the page scrolls to it, then it clears the header and the bar', () => {
    expect(checkout).toContain('scroll-margin-block: 96px 120px;');
  });
});
