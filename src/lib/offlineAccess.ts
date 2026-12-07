import { isNetworkFailure } from './networkFailure';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const key = (storeId: string, userId: string) => `mpz:offline-access:${storeId}:${userId}`;

/** Só a DiColore trabalha em campo sem sinal; as demais lojas mantêm o acesso sempre conferido online. */
export function usesOfflineAccess(pathname = typeof window === 'undefined' ? '' : window.location.pathname) {
  return pathname.split('/').filter(Boolean)[0]?.toLowerCase() === 'dicolore';
}

/** Guarda a última resposta autorizada do servidor para esta conta nesta loja. */
export function saveAccessSnapshot<T>(storeId: string, userId: string, access: T, now = Date.now()) {
  try { localStorage.setItem(key(storeId, userId), JSON.stringify({ savedAt: now, access })); } catch { /* armazenamento indisponível */ }
}

export function readAccessSnapshot<T>(storeId: string, userId: string, now = Date.now()): T | undefined {
  try {
    const raw = localStorage.getItem(key(storeId, userId));
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as { savedAt?: number; access?: T };
    if (!saved.access || !saved.savedAt || now - saved.savedAt > MAX_AGE_MS) return undefined;
    return saved.access;
  } catch { return undefined; }
}

/** Espera pela resposta do servidor antes de considerar que ele não está respondendo. */
export const ACCESS_GRACE_MS = 2500;

/**
 * O acesso guardado só vale quando o servidor não respondeu: sem sinal, falha
 * de rede ou consulta sem resposta além da espera. Toda resposta do servidor,
 * inclusive "sem acesso", substitui o que estava guardado.
 */
export function offlineAccessFallback<T>(state: { enabled: boolean; hasData: boolean; unreachable: boolean; error: unknown; snapshot: T | undefined }): T | undefined {
  if (!state.enabled || state.hasData) return undefined;
  return state.unreachable || isNetworkFailure(state.error) ? state.snapshot : undefined;
}
