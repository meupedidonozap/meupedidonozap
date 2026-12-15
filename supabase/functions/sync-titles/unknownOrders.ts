/** Limite de códigos por consulta do monitor. */
export const UNKNOWN_CODES_MAX = 3000;

/** Só códigos numéricos de pedido do ERP, sem repetição, na ordem recebida. */
export function cleanOrderCodes(codes: unknown[], max: number = UNKNOWN_CODES_MAX): string[] {
  return [...new Set(codes.map((c) => String(c ?? "").trim()).filter((c) => /^\d{1,12}$/.test(c)))].slice(0, max);
}

/**
 * Pedidos emitidos direto no ERP que a plataforma ainda não tem: dos códigos que o monitor
 * achou no ERP, devolve os que não estão espelhados (qualquer status, inclusive cancelado).
 */
export function unknownOrderCodes(asked: string[], known: string[]): string[] {
  const have = new Set(known.map((c) => String(c ?? "").trim()));
  return asked.filter((c) => !have.has(c));
}
