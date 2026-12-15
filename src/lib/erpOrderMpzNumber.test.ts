import { describe, expect, it } from 'vitest';
import { buildMpzNumberIndex, mpzNumberOfErpOrder } from './erpOrderMpzNumber';

const local = [
  { order_number: 1412, erp_order_code: '724414', customer: { customerCode: '87424' } },
  { order_number: 737, erp_order_code: null, customer: { customerCode: '90001' } },
];
const index = buildMpzNumberIndex(local);

describe('número do MPZ no pedido do ERP', () => {
  it('acha pelo código ERP gravado no pedido do MPZ', () => {
    expect(mpzNumberOfErpOrder({ codigo: '1412', codigo_importacao: '724414', cliente_codigo: '87424' }, index)).toBe('1412');
  });

  it('acha pelo número do MPZ quando o cliente é o mesmo', () => {
    expect(mpzNumberOfErpOrder({ codigo: '000737', codigo_importacao: '99001', cliente_codigo: '90001' }, index)).toBe('737');
  });

  it('não mostra número quando a referência do ERP é de outro cliente', () => {
    expect(mpzNumberOfErpOrder({ codigo: '737', codigo_importacao: '99002', cliente_codigo: '95555' }, index)).toBeNull();
  });

  it('pedido digitado direto no ERP não recebe número do MPZ', () => {
    expect(mpzNumberOfErpOrder({ codigo: '724500', codigo_importacao: '724500', cliente_codigo: '87424' }, index)).toBeNull();
  });
});
