import type { QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { storedAuthUser } from './authSession';

/** Último acesso autorizado guardado no aparelho (ver offlineAccess.ts). */
const ACCOUNT_KEY_PREFIXES = ['mpz:offline-access:'];

/** Consultas de permissão e de cadastro de quem está conectado. */
const ACCESS_QUERY_KEYS = new Set(['store-access', 'gate-profile', 'legacy-customer-account', 'customer-profile']);
export const isSignInAccessQuery = (queryKey: readonly unknown[]) => ACCESS_QUERY_KEYS.has(String(queryKey[0]));

type KeyStorage = Pick<Storage, 'length' | 'key' | 'removeItem'>;

/**
 * Apaga do aparelho só o que identifica o acesso da conta que saiu. Carrinho
 * (cart_*), cópia do carrinho, filas de pedidos e de visitas e rascunhos ficam
 * intactos: desconectar nunca pode fazer o usuário perder o que montou.
 */
export function clearAccountStorage(storage: KeyStorage | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): string[] {
  const removed: string[] = [];
  if (!storage) return removed;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && ACCOUNT_KEY_PREFIXES.some(prefix => key.startsWith(prefix))) removed.push(key);
    }
    removed.forEach(key => storage.removeItem(key));
  } catch { /* armazenamento indisponível */ }
  return removed;
}

/** Nenhuma resposta obtida para a conta anterior (ou sem conta) vale para a próxima. */
export function clearAccountData(queryClient: QueryClient, storage?: KeyStorage) {
  clearAccountStorage(storage);
  queryClient.removeQueries({ type: 'inactive' });
  void queryClient.resetQueries({ type: 'active' });
}

/** Depois de entrar, permissões e cadastro são relidos no servidor com a nova sessão. */
export function refreshAccessAfterSignIn(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ predicate: query => isSignInAccessQuery(query.queryKey) });
}

/**
 * Decide o que fazer a cada evento de sessão. Só a saída de verdade (SIGNED_OUT,
 * pelo usuário ou por desconexão no painel) ou a troca de conta limpam os dados;
 * sessão vazia por falta de internet não é saída e não limpa nada.
 */
export function createAccountWatcher(queryClient: QueryClient, initialUserId: string | null, storage?: KeyStorage) {
  let current = initialUserId;
  return (event: string, userId: string | null) => {
    if (event === 'SIGNED_OUT') {
      current = null;
      clearAccountData(queryClient, storage);
      return;
    }
    if (!userId || userId === current) return;
    current = userId;
    clearAccountData(queryClient, storage);
  };
}

export function watchAccountChanges(queryClient: QueryClient) {
  const handle = createAccountWatcher(queryClient, storedAuthUser()?.id ?? null);
  supabase.auth.onAuthStateChange((event, session) => handle(event, session?.user?.id ?? null));
}
