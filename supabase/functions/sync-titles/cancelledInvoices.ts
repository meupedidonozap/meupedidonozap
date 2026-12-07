/** Status SEFAZ de NF cancelada: a nota não vale como faturamento e o pedido dela não foi entregue. */
export const CANCELLED_INVOICE_STATUS = "101";
export const NF_CANCEL_REASON = "NF cancelada no ERP";

export const isCancelledInvoice = (status: unknown) => String(status ?? "").trim() === CANCELLED_INVOICE_STATUS;

/** Número da NF sem a série ("209490/55" -> "209490"). */
export const invoiceNumberOf = (value: unknown) => String(value ?? "").trim().split("/")[0].replace(/^0+(?=\d)/, "");

type CancelledInvoice = { filial_codigo: string; pedido_codigo: string; numero: string };

/**
 * Pedidos (chave filial|pedido) a marcar como cancelados por terem NF cancelada.
 * Um pedido que também tem NF válida (refaturado) nunca é cancelado.
 */
export function ordersCancelledByInvoice(cancelled: CancelledInvoice[], validOrderKeys: Iterable<string>): Map<string, string> {
  const valid = new Set(validOrderKeys);
  const out = new Map<string, string>();
  for (const inv of cancelled) {
    const pedido = String(inv.pedido_codigo || "").trim();
    if (!pedido || pedido === "0") continue;
    const key = `${String(inv.filial_codigo || "").trim() || "1"}|${pedido}`;
    if (!valid.has(key)) out.set(key, invoiceNumberOf(inv.numero));
  }
  return out;
}

type IncomingOrder = { status: string; nota_fiscal_numero: string | null; nf_cancelada?: string | null };

/**
 * Pedido que volta da view do ERP e já tinha NF cancelada: continua cancelado (status C),
 * a não ser que o ERP informe uma NF diferente (refaturamento), quando a marca é limpa.
 */
export function applyCancelledInvoice<T extends IncomingOrder>(order: T, cancelledNumber: string | null | undefined): T {
  const marked = invoiceNumberOf(cancelledNumber);
  if (!marked) return { ...order, nf_cancelada: null };
  const incoming = invoiceNumberOf(order.nota_fiscal_numero);
  if (incoming && incoming !== marked) return { ...order, nf_cancelada: null };
  return { ...order, status: "C", nota_fiscal_numero: null, nf_cancelada: marked };
}
