import { describe, it, expect } from 'vitest';
import { televendasOrderKeys, isTelevendasInvoice, splitTelevendasInvoices } from './televendasSplit';

const orders = [
  { external_key: '1|100', pedido_televendas: true, televendas_codigo: '9' },
  { external_key: '1|101', pedido_televendas: true, televendas_codigo: '5' },
  { external_key: '1|102', pedido_televendas: false, televendas_codigo: null },
];

describe('separação televendas x carteira', () => {
  it('NF do pedido emitido pela Denise (9) conta para ela', () => {
    expect(isTelevendasInvoice({ filial_codigo: '1', pedido_codigo: '100' }, televendasOrderKeys(orders, '09'))).toBe(true);
  });
  it('NF de pedido de outra operadora ou do vendedor não conta', () => {
    const k = televendasOrderKeys(orders, '9');
    expect(isTelevendasInvoice({ filial_codigo: '1', pedido_codigo: '101' }, k)).toBe(false);
    expect(isTelevendasInvoice({ filial_codigo: '1', pedido_codigo: '102' }, k)).toBe(false);
  });
});

describe('televendas vê tudo o que emitiu, de qualquer vendedor', () => {
  const keys = televendasOrderKeys(orders, '5');
  const invoices = [
    { filial_codigo: '1', pedido_codigo: '101', vendedor_codigo: '335', valor: 1337.5 }, // emitido pela operadora 5, vendedor fora da carteira
    { filial_codigo: '1', pedido_codigo: '102', vendedor_codigo: '62', valor: 200 },     // vendedor da carteira, pedido do próprio vendedor
    { filial_codigo: '1', pedido_codigo: '100', vendedor_codigo: '062', valor: 300 },    // carteira, mas emitido pela operadora 9
  ];
  it('NF de pedido emitido pela operadora conta para ela mesmo com vendedor fora da carteira', () => {
    const r = splitTelevendasInvoices(invoices, keys, ['62', '45'], true);
    expect(r.televendas.map(i => i.pedido_codigo)).toEqual(['101']);
  });
  it('total da carteira continua só com os vendedores atendidos', () => {
    const r = splitTelevendasInvoices(invoices, keys, ['62', '45'], true);
    expect(r.portfolio.map(i => i.pedido_codigo)).toEqual(['102', '100']);
  });
  it('com um vendedor escolhido, o televendas fica restrito a ele', () => {
    const r = splitTelevendasInvoices(invoices, keys, ['62'], false);
    expect(r.televendas).toEqual([]);
    expect(r.portfolio).toHaveLength(2);
  });
});
