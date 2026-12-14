import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));
import { shouldDisconnectLegacyAccount } from './legacyCustomerAccount';

describe('conta antiga de cliente DiColore', () => {
  it('desconecta cliente com conta antiga confirmada pelo servidor', () => {
    expect(shouldDisconnectLegacyAccount({ slug: 'dicolore', isStaff: false, serverAnswer: true })).toBe(true);
  });
  it('nunca desconecta sem resposta do servidor (sem internet)', () => {
    expect(shouldDisconnectLegacyAccount({ slug: 'dicolore', isStaff: false, serverAnswer: null })).toBe(false);
  });
  it('mantém quem entra pelo código e a equipe', () => {
    expect(shouldDisconnectLegacyAccount({ slug: 'dicolore', isStaff: false, serverAnswer: false })).toBe(false);
    expect(shouldDisconnectLegacyAccount({ slug: 'dicolore', isStaff: true, serverAnswer: true })).toBe(false);
  });
  it('não afeta outras lojas', () => {
    expect(shouldDisconnectLegacyAccount({ slug: 'jewos', isStaff: false, serverAnswer: true })).toBe(false);
  });
});
