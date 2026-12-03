import { describe, expect, it } from 'vitest';
import { buildCloneItems } from './orderClone';

const product = (over: any = {}) => ({
  id: 'p1', storeId: 's', code: 'A1', name: 'Escova', description: '', categoryId: 'c1', groupId: 'g1',
  basePrice: 10, suggestedPrice: 0, stock: 5, priceTable4: 20, priceTable9: 30, isActive: true, hasVariants: false,
  variants: [], images: [], ...over,
}) as any;

describe('clonar pedido', () => {
  it('copia os itens do ERP pelo código, com a quantidade do pedido e o preço atual da tabela do cliente', () => {
    const { items, skipped } = buildCloneItems([{ code: ' a1 ', quantity: 6 }], [product()], 9);
    expect(skipped).toEqual([]);
    expect(items).toEqual([expect.objectContaining({ productId: 'p1', code: 'A1', name: 'Escova', quantity: 6, price: 30, groupId: 'g1', categoryId: 'c1' })]);
  });

  it('não leva o desconto do pedido antigo: o novo pedido é recalculado pelas regras vigentes', () => {
    const { items } = buildCloneItems([{ productId: 'p1', quantity: 2, source: { discountPercent: 15, price: 1, observation: 'sem caixa' } }], [product()], 4);
    expect(items[0].discountPercent).toBeUndefined();
    expect(items[0].price).toBe(20);
    expect(items[0].observation).toBe('sem caixa');
  });

  it('deixa de fora e avisa produto inexistente, inativo ou sem preço na tabela do cliente', () => {
    const { items, skipped } = buildCloneItems(
      [{ code: 'A1', quantity: 1 }, { code: 'X9', quantity: 1 }, { code: 'B2', quantity: 1 }, { code: 'C3', quantity: 1 }],
      [product(), product({ id: 'p2', code: 'B2', isActive: false }), product({ id: 'p3', code: 'C3', priceTable9: 0 })], 9,
    );
    expect(items.map(i => i.code)).toEqual(['A1']);
    expect(skipped).toEqual(['X9', 'B2', 'C3']);
  });

  it('ignora linhas sem quantidade', () => {
    expect(buildCloneItems([{ code: 'A1', quantity: 0 }], [product()], 4)).toEqual({ items: [], skipped: [], outOfStock: [], dropped: [] });
  });

  it('com controle de estoque, produto sem saldo hoje fica de fora e é avisado à parte', () => {
    const lines = [{ code: 'A1', quantity: 3 }, { code: 'B2', quantity: 1 }];
    const products = [product(), product({ id: 'p2', code: 'B2', stock: 0 })];
    const on = buildCloneItems(lines, products, 4, true);
    expect(on.items.map(i => i.code)).toEqual(['A1']);
    expect(on.outOfStock).toEqual(['B2']);
    expect(on.skipped).toEqual([]);
    expect(buildCloneItems(lines, products, 4, false).items.map(i => i.code)).toEqual(['A1', 'B2']);
  });
});
