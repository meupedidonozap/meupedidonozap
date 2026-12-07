/**
 * Falha de rede (sem sinal, servidor inalcançável) nunca é sessão inválida:
 * quem chama decide guardar no aparelho ou tentar depois, sem pedir login.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (!error) return false;
  const e = error as { name?: string; message?: string; status?: number; details?: string; code?: string };
  if (e.name === 'AuthRetryableFetchError') return true;
  // Respostas do servidor de acesso (401/403/400) são decisões dele, não queda de rede.
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 500) return false;
  // Erro com código veio do banco (regra, permissão, tempo de consulta): o servidor respondeu.
  if (typeof e.code === 'string' && e.code) return false;
  const text = `${e.name || ''} ${e.message || ''} ${e.details || ''}`.toLowerCase();
  return /failed to fetch|load failed|networkerror|network request failed|network error|err_internet|err_network|fetch failed|timeout|timed out|aborted/.test(text);
}

/**
 * Confere se há conexão de verdade: o aparelho pode dizer "online" com sinal
 * fraco demais para gravar. Qualquer resposta HTTP conta como conexão.
 */
export async function hasConnection(timeoutMs = 4000): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (typeof fetch === 'undefined') return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(`/app-version.json?t=${Date.now()}`, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
