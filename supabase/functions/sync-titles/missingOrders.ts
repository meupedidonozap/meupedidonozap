/** Motivo gravado no pedido do site quando o ERP não devolve mais o pedido transmitido. */
export const ERP_CANCEL_REASON = "Cancelado/excluído no ERP";
/** Pedido recém-transmitido pode ainda não aparecer na view: só cancela depois desta carência. */
export const ERP_CANCEL_GRACE_MS = 30 * 60 * 1000;

type SiteOrder = { id: string; erp_order_code?: string | null; status?: string | null; erp_sent_at?: string | null };

/**
 * Pedidos do site a cancelar porque o código ERP sumiu da view.
 * Nunca cancela pedido já faturado no ERP, orçamento, já cancelado ou transmitido há pouco.
 */
export function siteOrdersToCancel(
  missingCodes: string[], invoicedCodes: string[], orders: SiteOrder[], now: number = Date.now(),
): string[] {
  const missing = new Set(missingCodes.map((c) => String(c).trim()).filter(Boolean));
  const invoiced = new Set(invoicedCodes.map((c) => String(c).trim()));
  return orders.filter((o) => {
    const code = String(o.erp_order_code || "").trim();
    if (!code || !missing.has(code) || invoiced.has(code)) return false;
    if (["cancelado", "orcamento"].includes(String(o.status || ""))) return false;
    const sent = o.erp_sent_at ? Date.parse(o.erp_sent_at) : NaN;
    return Number.isFinite(sent) && now - sent >= ERP_CANCEL_GRACE_MS;
  }).map((o) => o.id);
}
