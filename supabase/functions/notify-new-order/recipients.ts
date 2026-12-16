/** Quem da equipe atende um representante: regra única do aviso de pedido pendente. */

export interface StaffRow {
  user_id?: string | null;
  seller_codes?: unknown;
  is_active?: boolean | null;
}

/** Código do representante sem espaços e sem zeros à esquerda ("046" = "46"). */
export function sellerCodeKey(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, "") : text.toLowerCase();
}

/**
 * Usuários ativos da loja que têm o representante na sua lista de códigos:
 * o próprio vendedor e cada televendas que o atende. Lista vazia quando o
 * pedido não tem representante.
 */
export function staffUserIdsForSeller(staff: StaffRow[] | null | undefined, sellerCode: unknown): string[] {
  const key = sellerCodeKey(sellerCode);
  if (!key) return [];
  const ids = new Set<string>();
  for (const row of staff || []) {
    if (!row?.user_id || row.is_active === false) continue;
    const codes = Array.isArray(row.seller_codes) ? row.seller_codes : [];
    if (codes.some((code) => sellerCodeKey(code) === key)) ids.add(row.user_id);
  }
  return [...ids];
}
