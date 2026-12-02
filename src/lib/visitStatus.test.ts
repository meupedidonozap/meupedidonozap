import { describe, it, expect } from 'vitest';
import { isUnattendedCustomer, openVisitToFinish } from './visitStatus';

describe('isUnattendedCustomer', () => {
  it('mantém o cliente com check-in aberto na lista de não atendidos', () => {
    expect(isUnattendedCustomer('a', new Set(['a']), new Set(['a']))).toBe(true);
  });
  it('remove o cliente após o checkout', () => {
    expect(isUnattendedCustomer('a', new Set(['a']), new Set())).toBe(false);
  });
  it('cliente sem visita segue não atendido', () => {
    expect(isUnattendedCustomer('b', new Set(['a']), new Set())).toBe(true);
  });
});

describe('openVisitToFinish', () => {
  const visit = (id: string, checked_in_at: string, checked_out_at: string | null = null) => ({ id, checked_in_at, checked_out_at });
  it('com check-in aberto, o novo check-in é barrado e aponta o que deve ser encerrado', () => {
    expect(openVisitToFinish([visit('a', '2026-12-02T14:01:00Z')])?.id).toBe('a');
  });
  it('sem check-in aberto, o novo check-in é liberado', () => {
    expect(openVisitToFinish([visit('a', '2026-12-02T14:01:00Z', '2026-12-02T14:20:00Z')])).toBeNull();
    expect(openVisitToFinish([])).toBeNull();
  });
  it('com mais de um aberto, pede primeiro o mais antigo', () => {
    expect(openVisitToFinish([visit('novo', '2026-12-02T15:38:00Z'), visit('antigo', '2026-12-02T14:01:00Z')])?.id).toBe('antigo');
  });
});
