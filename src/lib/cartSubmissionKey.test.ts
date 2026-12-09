import { describe, it, expect } from 'vitest';
import { cartSubmissionKey } from './cartSubmissionKey';
const items = [{ productId: 'a', quantity: 2, price: 10 }, { productId: 'b', variantId: 'v', quantity: 1, price: 5 }];
describe('cartSubmissionKey', () => {
  it('mesmo carrinho reenviado gera a mesma chave (não duplica orçamento)', () => {
    expect(cartSubmissionKey('s', '98359', items)).toBe(cartSubmissionKey('s', '98359', [...items].reverse()));
  });
  it('carrinho alterado ou outro cliente gera chave nova', () => {
    expect(cartSubmissionKey('s', '98359', items)).not.toBe(cartSubmissionKey('s', '98359', [{ ...items[0], quantity: 3 }, items[1]]));
    expect(cartSubmissionKey('s', '98359', items)).not.toBe(cartSubmissionKey('s', '87965', items));
  });
});

import { resolveSubmissionAttempt, REPEAT_SUBMIT_WINDOW_MS } from './cartSubmissionKey';
describe('resolveSubmissionAttempt', () => {
  let n = 0;
  const makeId = () => `id-${++n}`;
  it('toque duplo no mesmo carrinho usa o mesmo código (um pedido só)', () => {
    const first = resolveSubmissionAttempt(null, 'sig', 1000, makeId);
    const second = resolveSubmissionAttempt(first, 'sig', 1003, makeId);
    expect(second.id).toBe(first.id);
  });
  it('carrinho alterado gera código novo', () => {
    const first = resolveSubmissionAttempt(null, 'sig', 1000, makeId);
    expect(resolveSubmissionAttempt(first, 'outro', 1003, makeId).id).not.toBe(first.id);
  });
  it('mesmo carrinho depois da janela é pedido novo', () => {
    const first = resolveSubmissionAttempt(null, 'sig', 1000, makeId);
    expect(resolveSubmissionAttempt(first, 'sig', 1000 + REPEAT_SUBMIT_WINDOW_MS, makeId).id).not.toBe(first.id);
  });
});
