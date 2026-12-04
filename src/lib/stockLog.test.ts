import { beforeEach, describe, expect, it } from 'vitest';
import { setEditingQuote } from './quoteEditing';
import { addPendingStockLog, clearPendingStockLog, mergeStockLog, readPendingStockLog, removalReason, stockLogEntries, REASON_INACTIVE, REASON_PRICE, REASON_STOCK } from './stockLog';

const product = (over: any = {}) => ({ id: 'p1', code: 'A1', name: 'Escova', stock: 5, priceTable4: 20, isActive: true, hasVariants: false, variants: [], ...over }) as any;
const item = (over: any = {}) => ({ productId: 'p1', name: 'Escova', code: 'A1', price: 10, quantity: 6, ...over }) as any;

describe('log do pedido: itens removidos ou reduzidos', () => {
  beforeEach(() => { localStorage.clear(); setEditingQuote({ id: 'o1', storeId: 's1', customerName: 'Cliente' }); });

  it('não registra nada em carrinho novo ou clonagem: só em pedido salvo que está em edição', () => {
    setEditingQuote(null);
    addPendingStockLog('s1', stockLogEntries([item()], REASON_STOCK, 'Carrinho'));
    expect(readPendingStockLog('s1')).toEqual([]);
    setEditingQuote({ id: 'o1', storeId: 's1', customerName: 'Cliente' });
    addPendingStockLog('s1', stockLogEntries([item()], REASON_STOCK, 'Carrinho'));
    expect(readPendingStockLog('s1')).toHaveLength(1);
  });

  it('guarda código, descrição e a quantidade que estava no carrinho do item removido', () => {
    const [e] = stockLogEntries([item()], REASON_STOCK, 'Finalização', '2026-12-03T12:00:00.000Z');
    expect(e).toEqual({ at: '2026-12-03T12:00:00.000Z', action: 'removido', code: 'A1', name: 'Escova', requested: 6, kept: 0, reason: 'Sem estoque', where: 'Finalização' });
  });

  it('registra como reduzido quando parte da quantidade foi mantida', () => {
    const [e] = stockLogEntries([{ ...item(), kept: 2 }], REASON_STOCK, 'Carrinho');
    expect(e).toMatchObject({ action: 'reduzido', requested: 6, kept: 2 });
  });

  it('identifica o motivo: sem estoque, sem preço na tabela ou fora do catálogo', () => {
    expect(removalReason(item(), [product({ stock: 0 })], 4, true)).toBe(REASON_STOCK);
    expect(removalReason(item(), [product({ priceTable4: 0 })], 4, true)).toBe(REASON_PRICE);
    expect(removalReason(item(), [product({ isActive: false })], 4, true)).toBe(REASON_INACTIVE);
    expect(removalReason(item({ productId: 'x' }), [product()], 4, true)).toBe(REASON_INACTIVE);
  });

  it('mantém as ocorrências no aparelho até o pedido ser gravado, sem repetir a mesma', () => {
    const entries = stockLogEntries([item()], REASON_STOCK, 'Carrinho');
    addPendingStockLog('s1', entries);
    addPendingStockLog('s1', stockLogEntries([item()], REASON_STOCK, 'Carrinho'));
    expect(readPendingStockLog('s1')).toHaveLength(1);
    expect(readPendingStockLog('outra-loja')).toEqual([]);
    clearPendingStockLog('s1');
    expect(readPendingStockLog('s1')).toEqual([]);
  });

  it('descarta ocorrências antigas de um carrinho abandonado', () => {
    addPendingStockLog('s1', stockLogEntries([item()], REASON_STOCK, 'Carrinho', '2026-12-01T00:00:00.000Z'));
    expect(readPendingStockLog('s1', new Date('2026-12-03T00:00:00.000Z').getTime())).toEqual([]);
  });

  it('ao salvar, soma ao log já gravado no pedido e identifica quem fez', () => {
    const old = stockLogEntries([item({ code: 'B2', name: 'Pente' })], REASON_STOCK, 'Carrinho', '2026-12-01T10:00:00.000Z').map(e => ({ ...e, by: 'Grazi' }));
    const merged = mergeStockLog(old, stockLogEntries([item()], REASON_STOCK, 'Finalização', '2026-12-03T10:00:00.000Z'), 'João');
    expect(merged.map(e => [e.code, e.by])).toEqual([['B2', 'Grazi'], ['A1', 'João']]);
    expect(mergeStockLog(merged, stockLogEntries([item()], REASON_STOCK, 'Finalização', '2026-12-03T10:00:00.000Z'), 'João')).toHaveLength(2);
    expect(mergeStockLog(null, [], 'João')).toEqual([]);
  });
});

describe('log do pedido: quantidade original x enviada', () => {
  it('mostra somente os produtos removidos ou diminuídos', async () => {
    const { itemChanges, piecesLabel } = await import('./stockLog');
    const rows = itemChanges([
      { code: '7898418090507', name: 'A', orig: 2, sent: 0 },
      { code: '7898418090040', name: 'B', orig: 50, sent: 25 },
      { code: '7898418090001', name: 'C', orig: 3, sent: 3 },
      { code: '7898418090002', name: 'D', orig: 0, sent: 10 },
    ]);
    expect(rows.map(r => `${r.code} - ${piecesLabel(r.orig)} / ${piecesLabel(r.sent)}`)).toEqual([
      '7898418090507 - 2 peças / 0 peças',
      '7898418090040 - 50 peças / 25 peças',
    ]);
    expect(piecesLabel(1)).toBe('1 peça');
    expect(itemChanges(null)).toEqual([]);
  });
});
