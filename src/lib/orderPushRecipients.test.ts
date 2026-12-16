import { describe, expect, it } from 'vitest';
import { sellerCodeKey, staffUserIdsForSeller } from '../../supabase/functions/notify-new-order/recipients';

const staff = [
  { user_id: 'silvana', seller_codes: ['308'], is_active: true },
  { user_id: 'grazi', seller_codes: ['45', '53', '46', '21', '308', '62', '125', '335'], is_active: true },
  { user_id: 'denise', seller_codes: ['293', '32', '4'], is_active: true },
  { user_id: 'gerente', seller_codes: [], is_active: true },
];

describe('aviso de pedido pendente: quem da equipe recebe', () => {
  it('avisa o vendedor e a televendas que tem o representante na sua lista', () => {
    expect(staffUserIdsForSeller(staff, '308')).toEqual(['silvana', 'grazi']);
  });

  it('televendas recebe de qualquer representante da lista, não só do primeiro', () => {
    for (const code of ['45', '53', '46', '21', '62', '125', '335']) {
      expect(staffUserIdsForSeller(staff, code)).toContain('grazi');
    }
  });

  it('não avisa televendas que não atende o representante', () => {
    expect(staffUserIdsForSeller(staff, '308')).not.toContain('denise');
    expect(staffUserIdsForSeller(staff, '999')).toEqual([]);
  });

  it('ignora usuário desativado e pedido sem representante', () => {
    expect(staffUserIdsForSeller([{ user_id: 'x', seller_codes: ['308'], is_active: false }], '308')).toEqual([]);
    expect(staffUserIdsForSeller(staff, '')).toEqual([]);
    expect(staffUserIdsForSeller(staff, null)).toEqual([]);
  });

  it('compara códigos sem espaços e sem zeros à esquerda', () => {
    expect(sellerCodeKey(' 046 ')).toBe('46');
    expect(staffUserIdsForSeller([{ user_id: 'rita', seller_codes: [' 46'], is_active: true }], '046')).toEqual(['rita']);
  });
});
