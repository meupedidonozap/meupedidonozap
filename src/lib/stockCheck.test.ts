import { describe, expect, it } from 'vitest';
import { outOfStockCartItems } from './stockCheck';

const product = (over: any = {}) => ({ id: 'p1', code: 'A1', name: 'Escova', stock: 5, isActive: true, hasVariants: false, variants: [], ...over }) as any;
const item = (over: any = {}) => ({ productId: 'p1', name: 'Escova', code: 'A1', price: 10, quantity: 2, ...over }) as any;

describe('saldo de estoque antes de finalizar', () => {
  it('barra item com saldo zerado ou negativo e deixa passar quem tem saldo', () => {
    const out = outOfStockCartItems(
      [item(), item({ productId: 'p2', code: 'B2' }), item({ productId: 'p3', code: 'C3' })],
      [product(), product({ id: 'p2', stock: 0 }), product({ id: 'p3', stock: -4 })], true,
    );
    expect(out.map(i => i.code)).toEqual(['B2', 'C3']);
  });

  it('usa o saldo da variação quando o item tem variação', () => {
    const p = product({ hasVariants: true, stock: 9, variants: [{ id: 'v1', stock: 0 }, { id: 'v2', stock: 3 }] });
    expect(outOfStockCartItems([item({ variantId: 'v1', code: 'V1' }), item({ variantId: 'v2', code: 'V2' })], [p], true).map(i => i.code)).toEqual(['V1']);
  });

  it('não barra nada em loja sem controle de estoque', () => {
    expect(outOfStockCartItems([item()], [product({ stock: 0 })], false)).toEqual([]);
  });
});
