import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { storageKey: 'sb-test-auth-token', getUser: vi.fn() } } }));
vi.mock('idb-keyval', () => ({ get: vi.fn(async () => undefined), set: vi.fn(async () => undefined) }));

import { supabase } from '@/integrations/supabase/client';
import { isNetworkFailure } from './networkFailure';
import { getVerifiedUser, resolveSessionUser, resolveVerifiedUser, storedAuthUser } from './authSession';
import { offlineAccessFallback, readAccessSnapshot, saveAccessSnapshot, usesOfflineAccess } from './offlineAccess';
import { applyQueuedVisits, lateGpsCheckin, NO_GPS_NOTE, visitInsertRow, type QueuedVisit } from './visitQueue';

const seller = { id: 'vendedor' } as never;
const visit = (patch: Partial<QueuedVisit> = {}): QueuedVisit => ({
  id: 'v1', storeId: 's1', userId: 'vendedor', customerProfileId: 'c1', customerName: 'Cliente', sellerCode: '46',
  checkedInAt: '2026-12-07T13:00:00.000Z', lat: -27.1, lng: -48.9, distanceMeters: 12, reference: { lat: -27.1, lng: -48.9 },
  radius: 300, checkinSent: false, status: 'queued', ...patch,
});

beforeEach(() => { localStorage.clear(); vi.mocked(supabase.auth.getUser).mockReset(); });

describe('Falta de internet nunca desconecta o usuário', () => {
  it('reconhece queda de rede e não confunde com acesso recusado pelo servidor', () => {
    expect(isNetworkFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkFailure({ name: 'AuthRetryableFetchError', message: 'Load failed', status: 0 })).toBe(true);
    expect(isNetworkFailure({ message: 'TypeError: Failed to fetch', code: '' })).toBe(true);
    expect(isNetworkFailure({ name: 'AuthApiError', message: 'Invalid Refresh Token', status: 400 })).toBe(false);
    expect(isNetworkFailure({ message: 'new row violates row-level security policy', code: '42501' })).toBe(false);
    expect(isNetworkFailure(null)).toBe(false);
  });
  it('sessão vazia por token vencido sem sinal mantém a conta do aparelho; só sair desconecta', () => {
    expect(resolveSessionUser('INITIAL_SESSION', null, seller)).toBe(seller);
    expect(resolveSessionUser('TOKEN_REFRESHED', null, seller)).toBe(seller);
    expect(resolveSessionUser('SIGNED_OUT', null, seller)).toBeNull();
    expect(resolveSessionUser('INITIAL_SESSION', null, null)).toBeNull();
  });
  it('conferência no servidor: falha de rede mantém a conta, recusa do servidor não', () => {
    expect(resolveVerifiedUser(null, new TypeError('Failed to fetch'), seller)).toBe(seller);
    expect(resolveVerifiedUser(null, { name: 'AuthApiError', status: 403, message: 'invalid JWT' }, seller)).toBeNull();
    expect(resolveVerifiedUser(null, null, seller)).toBeNull();
  });
  it('gravações usam a conta do aparelho quando o servidor está inalcançável', async () => {
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: 'vendedor' } }));
    expect(storedAuthUser()?.id).toBe('vendedor');
    vi.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 } } as never);
    expect((await getVerifiedUser()).data.user?.id).toBe('vendedor');
    vi.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: null }, error: { name: 'AuthApiError', message: 'invalid JWT', status: 403 } } as never);
    const refused = await getVerifiedUser();
    expect(refused.data.user).toBeNull();
    expect(refused.error).toBeTruthy();
  });
});

describe('Acesso do vendedor sem sinal', () => {
  const snapshot = { role: 'vendedor' };
  it('usa o último acesso autorizado somente quando o servidor não respondeu', () => {
    expect(offlineAccessFallback({ enabled: true, hasData: false, unreachable: true, error: null, snapshot })).toBe(snapshot);
    expect(offlineAccessFallback({ enabled: true, hasData: false, unreachable: false, error: new TypeError('Failed to fetch'), snapshot })).toBe(snapshot);
    expect(offlineAccessFallback({ enabled: true, hasData: false, unreachable: false, error: null, snapshot })).toBeUndefined();
    expect(offlineAccessFallback({ enabled: true, hasData: false, unreachable: false, error: { code: '42501', message: 'permission denied' }, snapshot })).toBeUndefined();
    expect(offlineAccessFallback({ enabled: true, hasData: true, unreachable: true, error: null, snapshot })).toBeUndefined();
    expect(offlineAccessFallback({ enabled: false, hasData: false, unreachable: true, error: null, snapshot })).toBeUndefined();
  });
  it('vale só na DiColore, por conta e loja, e expira em 7 dias', () => {
    expect(usesOfflineAccess('/dicolore/vendedor/vendas')).toBe(true);
    expect(usesOfflineAccess('/jewosnewborn')).toBe(false);
    saveAccessSnapshot('s1', 'vendedor', snapshot, 1000);
    expect(readAccessSnapshot('s1', 'vendedor', 2000)).toEqual(snapshot);
    expect(readAccessSnapshot('s1', 'outro', 2000)).toBeUndefined();
    expect(readAccessSnapshot('s1', 'vendedor', 1000 + 8 * 24 * 3600 * 1000)).toBeUndefined();
  });
});

describe('Check-in e check-out guardados no aparelho', () => {
  it('check-in sem GPS é registrado com a posição de quando o sinal volta, mesmo longe do cliente', () => {
    const item = visit({ lat: null, lng: null });
    const far = lateGpsCheckin(item, { lat: -27.2, lng: -48.9 });
    expect(far.lat).toBe(-27.2);
    expect(far.distanceMeters).toBeGreaterThan(10_000);
    expect(far.outOfRangeNotes).toBe(NO_GPS_NOTE);
    expect(lateGpsCheckin({ reference: null, outOfRangeNotes: 'Portão fechado' }, { lat: -27.1, lng: -48.9 })).toMatchObject({ distanceMeters: 0, outOfRangeNotes: `Portão fechado — ${NO_GPS_NOTE}` });
  });
  it('envia com o mesmo id e o horário em que o vendedor fez o check-in', () => {
    const row = visitInsertRow(visit());
    expect(row.id).toBe('v1');
    expect(row.checked_in_at).toBe('2026-12-07T13:00:00.000Z');
    expect(row).not.toHaveProperty('checked_out_at');
  });
  it('entrada e saída feitas sem internet seguem juntas, com a duração real', () => {
    const row = visitInsertRow(visit({ checkout: { at: '2026-12-07T13:30:00.000Z', lat: null, lng: null, reason: 'Venda realizada', notes: null } }));
    expect(row.checked_out_at).toBe('2026-12-07T13:30:00.000Z');
    expect(row.duration_seconds).toBe(1800);
    expect(row.checkout_reason).toBe('Venda realizada');
  });
  it('a tela mostra o check-in pendente como aberto e fecha a visita com saída pendente', () => {
    const server = [{ id: 'srv', checked_in_at: '2026-12-07T10:00:00.000Z', checked_out_at: null as string | null, customer_profile_id: 'c2' }];
    const merged = applyQueuedVisits(server, [
      visit(),
      visit({ id: 'srv', customerProfileId: 'c2', checkinSent: true, checkedInAt: '2026-12-07T10:00:00.000Z', checkout: { at: '2026-12-07T10:20:00.000Z', lat: null, lng: null, reason: 'Venda realizada', notes: null } }),
    ]);
    expect(merged.map(v => v.id)).toEqual(['v1', 'srv']);
    expect(merged[0].checked_out_at).toBeNull();
    expect(merged[1].checked_out_at).toBe('2026-12-07T10:20:00.000Z');
    expect(applyQueuedVisits(server, [])).toBe(server);
  });
});
