import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
import { clearAccountStorage, createAccountWatcher, isSignInAccessQuery } from './sessionCleanup';

const seed = () => {
  const client = new QueryClient();
  client.setQueryData(['store-access', 'loja', 'vendedor', 'identity-v2'], { isStoreUser: false });
  client.setQueryData(['gate-profile', 'vendedor', 'loja'], null);
  return client;
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('cart_loja', 'carrinho');
  localStorage.setItem('mpz_cart_backup_1', 'copia');
  localStorage.setItem('offline_visit_queue_v1', 'visitas');
  localStorage.setItem('mpz:offline-access:loja:vendedor', 'acesso');
});

describe('Desconectar limpa os dados da conta e nunca o carrinho', () => {
  it('ao sair apaga permissões guardadas e mantém carrinho, cópia do carrinho e filas', () => {
    const client = seed();
    createAccountWatcher(client, 'vendedor', localStorage)('SIGNED_OUT', null);
    expect(client.getQueryData(['store-access', 'loja', 'vendedor', 'identity-v2'])).toBeUndefined();
    expect(client.getQueryData(['gate-profile', 'vendedor', 'loja'])).toBeUndefined();
    expect(localStorage.getItem('mpz:offline-access:loja:vendedor')).toBeNull();
    expect(localStorage.getItem('cart_loja')).toBe('carrinho');
    expect(localStorage.getItem('mpz_cart_backup_1')).toBe('copia');
    expect(localStorage.getItem('offline_visit_queue_v1')).toBe('visitas');
  });
  it('sessão vazia por falta de internet não limpa nada', () => {
    const client = seed();
    const handle = createAccountWatcher(client, 'vendedor', localStorage);
    handle('TOKEN_REFRESHED', null);
    handle('INITIAL_SESSION', 'vendedor');
    handle('SIGNED_IN', 'vendedor');
    expect(client.getQueryData(['store-access', 'loja', 'vendedor', 'identity-v2'])).toEqual({ isStoreUser: false });
    expect(localStorage.getItem('mpz:offline-access:loja:vendedor')).toBe('acesso');
  });
  it('entrar de novo depois de desconectado não reaproveita resposta antiga de permissão', () => {
    const client = new QueryClient();
    const handle = createAccountWatcher(client, 'vendedor', localStorage);
    handle('SIGNED_OUT', null);
    client.setQueryData(['store-access', 'loja', 'vendedor', 'identity-v2'], { isStoreUser: false });
    handle('SIGNED_IN', 'vendedor');
    expect(client.getQueryData(['store-access', 'loja', 'vendedor', 'identity-v2'])).toBeUndefined();
    expect(localStorage.getItem('cart_loja')).toBe('carrinho');
  });
  it('trocar de conta sem sair também limpa os dados da anterior', () => {
    const client = seed();
    createAccountWatcher(client, 'vendedor', localStorage)('SIGNED_IN', 'outro');
    expect(client.getQueryData(['store-access', 'loja', 'vendedor', 'identity-v2'])).toBeUndefined();
  });
  it('a limpeza do aparelho só alcança chaves de acesso', () => {
    expect(clearAccountStorage(localStorage)).toEqual(['mpz:offline-access:loja:vendedor']);
    expect(isSignInAccessQuery(['store-access', 'x'])).toBe(true);
    expect(isSignInAccessQuery(['products', 'x'])).toBe(false);
  });
});
