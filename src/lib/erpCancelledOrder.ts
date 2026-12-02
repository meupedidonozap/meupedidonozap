/** Pedido transmitido e depois cancelado/excluído no ERP: some das listas de quem não é administrador. */
export const hiddenFromCustomer = (o: { status?: unknown; erp_order_code?: unknown }) =>
  o.status === 'cancelado' && !!String(o.erp_order_code || '').trim();
