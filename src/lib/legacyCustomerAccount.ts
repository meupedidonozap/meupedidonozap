import { supabase } from '@/integrations/supabase/client';

export const LEGACY_ACCESS_MESSAGE =
  'Seu acesso foi atualizado! Agora a entrada é feita com o seu Código de Cliente e a Senha informados pelo seu representante.';

/**
 * Conta antiga de cliente (e-mail próprio, sem código ERP) só é desconectada na DiColore e
 * somente quando o servidor confirmou: sem resposta (falta de sinal, erro) ninguém é desconectado.
 */
export function shouldDisconnectLegacyAccount(input: { slug?: string; isStaff: boolean; serverAnswer: boolean | null }): boolean {
  return input.slug === 'dicolore' && !input.isStaff && input.serverAnswer === true;
}

/** true/false é a resposta do servidor sobre a conta conectada; null quando ele não respondeu. */
export async function fetchLegacyCustomerAccount(): Promise<boolean | null> {
  try {
    const { data, error } = await supabase.rpc('dicolore_legacy_customer_account');
    if (error) return null;
    return data === true;
  } catch { return null; }
}
