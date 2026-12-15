import { describe, expect, it } from 'vitest';
import { cleanOrderCodes, unknownOrderCodes } from '../../supabase/functions/sync-titles/unknownOrders';

describe('pedidos emitidos direto no ERP', () => {
  it('devolve só os códigos que o MPZ ainda não tem, na ordem do ERP', () => {
    expect(unknownOrderCodes(['724500', '724414', '724499'], ['724414 ', '99353'])).toEqual(['724500', '724499']);
  });

  it('nada a buscar quando todos já estão espelhados', () => {
    expect(unknownOrderCodes(['724414'], ['724414'])).toEqual([]);
  });

  it('aceita apenas códigos numéricos, sem repetição e dentro do limite', () => {
    expect(cleanOrderCodes([' 724500 ', '724500', 'abc', null, 12, '1;drop'], 2)).toEqual(['724500', '12']);
  });
});
