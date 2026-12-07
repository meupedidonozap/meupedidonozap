import type { AuthError, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { isNetworkFailure } from './networkFailure';

function storageKey(): string | null {
  const own = (supabase.auth as unknown as { storageKey?: string } | undefined)?.storageKey;
  if (own) return own;
  try {
    const ref = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname.split('.')[0];
    return ref ? `sb-${ref}-auth-token` : null;
  } catch { return null; }
}

/** Conta gravada neste aparelho; some somente quando o usuário sai ou o servidor revoga o acesso. */
export function storedAuthUser(): User | null {
  try {
    const key = storageKey();
    const raw = key ? localStorage.getItem(key) : null;
    if (!raw) return null;
    const user = (JSON.parse(raw) as { user?: User } | null)?.user;
    return user?.id ? user : null;
  } catch { return null; }
}

/**
 * Quem está conectado depois de um evento de sessão. Sem internet o token
 * vencido não renova e a sessão chega vazia: isso não é sair, então a conta
 * gravada no aparelho continua valendo. Só SIGNED_OUT desconecta.
 */
export function resolveSessionUser(event: string, sessionUser: User | null, stored: User | null): User | null {
  if (sessionUser) return sessionUser;
  return event === 'SIGNED_OUT' ? null : stored;
}

/** Resultado da conferência no servidor; falha de rede mantém a conta do aparelho. */
export function resolveVerifiedUser(user: User | null, error: unknown, stored: User | null): User | null {
  if (user) return user;
  return isNetworkFailure(error) ? stored : null;
}

/**
 * Mesmo formato de supabase.auth.getUser(), mas uma queda de rede não vira
 * "faça login novamente": devolve a conta do aparelho e a gravação seguinte
 * falha (ou entra na fila) como erro de conexão. O servidor continua
 * autorizando cada leitura e gravação.
 */
export async function getVerifiedUser(): Promise<{ data: { user: User | null }; error: AuthError | null }> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (data?.user) return { data: { user: data.user }, error: null };
    const user = resolveVerifiedUser(null, error, storedAuthUser());
    return { data: { user }, error: user ? null : error };
  } catch (thrown) {
    const user = resolveVerifiedUser(null, thrown, storedAuthUser());
    return { data: { user }, error: user ? null : (thrown as AuthError) };
  }
}
