import { describe, expect, it } from 'vitest';
import { applyCancelledInvoice, isCancelledInvoice, ordersCancelledByInvoice } from '../../supabase/functions/sync-titles/cancelledInvoices';

describe('NF cancelada (101) cancela o pedido do ERP', () => {
  it('só o status 101 é NF cancelada', () => {
    expect(isCancelledInvoice('101')).toBe(true);
    expect(isCancelledInvoice(' 101 ')).toBe(true);
    expect(isCancelledInvoice('100')).toBe(false);
    expect(isCancelledInvoice('102')).toBe(false);
  });
  it('pedido 718594 com NF 204797 cancelada é marcado como cancelado', () => {
    const r = ordersCancelledByInvoice([{ filial_codigo: '1', pedido_codigo: '718594', numero: '204797' }], []);
    expect([...r]).toEqual([['1|718594', '204797']]);
  });
  it('pedido refaturado com NF válida e NF sem pedido não são cancelados', () => {
    const r = ordersCancelledByInvoice([
      { filial_codigo: '1', pedido_codigo: '95761', numero: '194204' },
      { filial_codigo: '1', pedido_codigo: '0', numero: '190423' },
    ], ['1|95761']);
    expect(r.size).toBe(0);
  });
  it('pedido com NF cancelada continua cancelado quando a view o devolve com OF e sem NF', () => {
    const r = applyCancelledInvoice({ status: 'S', nota_fiscal_numero: null }, '204797');
    expect(r).toMatchObject({ status: 'C', nota_fiscal_numero: null, nf_cancelada: '204797' });
    expect(applyCancelledInvoice({ status: 'F', nota_fiscal_numero: '204797/55' }, '204797').status).toBe('C');
  });
  it('nova NF diferente (refaturamento) reabre o pedido e limpa a marca', () => {
    const r = applyCancelledInvoice({ status: 'F', nota_fiscal_numero: '204900/55' }, '204797');
    expect(r).toMatchObject({ status: 'F', nota_fiscal_numero: '204900/55', nf_cancelada: null });
  });
  it('pedido sem NF cancelada não muda', () => {
    expect(applyCancelledInvoice({ status: 'S', nota_fiscal_numero: null }, null)).toMatchObject({ status: 'S', nf_cancelada: null });
  });
});
