import { describe, expect, it } from 'vitest';
import { resultsSellerCodes, toggleResultsSeller } from './resultsSellerSelection';
import { comparePeriods } from './periodCompare';
import { splitTelevendasInvoices } from './televendasSplit';

describe('seleção de representantes nos resultados', () => {
  it('seleciona dois representantes e soma somente os resultados deles', () => {
    const selection = toggleResultsSeller(toggleResultsSeller(null, '04'), '335');
    const codes = resultsSellerCodes('admin', selection, []);
    const rows = [
      { seller: '4', date: '2026-12-10', value: 100 },
      { seller: '335', date: '2026-12-10', value: 250 },
      { seller: '62', date: '2026-12-10', value: 900 },
    ];
    expect(codes).toEqual(['335', '4']);
    expect(comparePeriods(rows.filter(row => codes.includes(row.seller)), new Date(2026, 11, 11)).current).toEqual({ count: 2, total: 350 });
  });

  it('mantém seleção individual e volta a todos ao retirar a última seleção', () => {
    expect(toggleResultsSeller(['4', '335'], '04')).toEqual(['335']);
    expect(toggleResultsSeller(['335'], '335')).toBeNull();
    expect(resultsSellerCodes('admin', null, [])).toEqual([]);
  });

  it('mantém o escopo permitido do televendas e do vendedor', () => {
    expect(resultsSellerCodes('televendas', ['04', '335', '62'], ['4', '335'])).toEqual(['335', '4']);
    expect(resultsSellerCodes('televendas', null, ['4', '335'])).toEqual(['4', '335']);
    expect(resultsSellerCodes('vendedor', ['335'], ['4'])).toEqual(['4']);
  });

  it('soma a carteira e a parte do televendas dos múltiplos representantes escolhidos', () => {
    const invoices = [
      { filial_codigo: '1', pedido_codigo: '100', vendedor_codigo: '04', value: 100 },
      { filial_codigo: '1', pedido_codigo: '101', vendedor_codigo: '335', value: 250 },
      { filial_codigo: '1', pedido_codigo: '102', vendedor_codigo: '62', value: 900 },
    ];
    const codes = resultsSellerCodes('televendas', ['4', '335'], ['4', '335', '62']);
    const split = splitTelevendasInvoices(invoices, new Set(['1|100', '1|101', '1|102']), codes, false);
    expect(split.portfolio.reduce((sum, row) => sum + row.value, 0)).toBe(350);
    expect(split.televendas.reduce((sum, row) => sum + row.value, 0)).toBe(350);
  });
});