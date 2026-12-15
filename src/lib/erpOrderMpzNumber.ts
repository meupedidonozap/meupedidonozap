/** Número do pedido do MPZ que deu origem a um pedido do ERP, conferido contra os pedidos do MPZ carregados. */
const trim = (v: unknown) => String(v ?? '').trim();

export type MpzNumberIndex = Map<string, string>;

/** Índice pelos dois vínculos possíveis: código ERP gravado no pedido do MPZ, ou número do MPZ + cliente. */
export function buildMpzNumberIndex(localOrders: any[]): MpzNumberIndex {
  const map: MpzNumberIndex = new Map();
  for (const o of localOrders || []) {
    const number = trim(o?.order_number);
    if (!/^\d+$/.test(number)) continue;
    const erp = trim(o.erp_order_code);
    if (erp && !map.has(`e:${erp}`)) map.set(`e:${erp}`, number);
    map.set(`n:${number}|${trim(o.customer?.customerCode)}`, number);
  }
  return map;
}

/**
 * Só devolve um número confirmado: a referência do ERP (codigo) também guarda números de outros
 * sistemas, então ela vale apenas quando existe um pedido do MPZ com esse número para o mesmo cliente.
 */
export function mpzNumberOfErpOrder(
  erp: { codigo?: unknown; codigo_importacao?: unknown; cliente_codigo?: unknown } | null | undefined,
  index: MpzNumberIndex,
): string | null {
  if (!erp) return null;
  const byErp = index.get(`e:${trim(erp.codigo_importacao)}`);
  if (byErp) return byErp;
  const ref = trim(erp.codigo);
  if (!/^\d+$/.test(ref)) return null;
  return index.get(`n:${String(Number(ref))}|${trim(erp.cliente_codigo)}`) ?? null;
}
