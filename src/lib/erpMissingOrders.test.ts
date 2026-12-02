import { describe, expect, it } from 'vitest';
import { siteOrdersToCancel } from '../../supabase/functions/sync-titles/missingOrders';
import { hiddenFromCustomer } from './erpCancelledOrder';

const now = Date.parse('2026-12-02T22:00:00Z');
const old = '2026-12-02T18:19:58Z';

describe('pedido transmitido que sumiu da view do ERP', () => {
  it('cancela o pedido do site cujo código ERP não está mais na view', () => {
    expect(siteOrdersToCancel(['723876'], [], [
      { id: 'a', erp_order_code: '723876', status: 'confirmado', erp_sent_at: old },
      { id: 'b', erp_order_code: '723890', status: 'confirmado', erp_sent_at: old },
    ], now)).toEqual(['a']);
  });

  it('não cancela pedido já faturado no ERP', () => {
    expect(siteOrdersToCancel(['99238'], ['99238'], [
      { id: 'a', erp_order_code: '99238', status: 'entregue', erp_sent_at: old },
    ], now)).toEqual([]);
  });

  it('não cancela pedido transmitido há menos de 30 minutos', () => {
    expect(siteOrdersToCancel(['723895'], [], [
      { id: 'a', erp_order_code: '723895', status: 'confirmado', erp_sent_at: '2026-12-02T21:45:00Z' },
    ], now)).toEqual([]);
  });

  it('ignora orçamento, pedido já cancelado e pedido sem data de transmissão', () => {
    expect(siteOrdersToCancel(['1', '2', '3'], [], [
      { id: 'a', erp_order_code: '1', status: 'orcamento', erp_sent_at: old },
      { id: 'b', erp_order_code: '2', status: 'cancelado', erp_sent_at: old },
      { id: 'c', erp_order_code: '3', status: 'confirmado', erp_sent_at: null },
    ], now)).toEqual([]);
  });
});

describe('histórico do cliente', () => {
  it('oculta o pedido cancelado no ERP e mantém os demais', () => {
    expect(hiddenFromCustomer({ status: 'cancelado', erp_order_code: '723876' })).toBe(true);
    expect(hiddenFromCustomer({ status: 'cancelado', erp_order_code: null })).toBe(false);
    expect(hiddenFromCustomer({ status: 'confirmado', erp_order_code: '723890' })).toBe(false);
  });
});
