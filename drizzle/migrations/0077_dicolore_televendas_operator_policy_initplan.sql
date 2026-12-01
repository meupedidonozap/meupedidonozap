ALTER POLICY "ERP orders visible to issuing telesales operator" ON public.erp_orders
USING (pedido_televendas AND public.is_televendas_operator_order((select auth.uid()), store_id, external_key));

ALTER POLICY "Invoices visible to issuing telesales operator" ON public.customer_invoices
USING (
  pedido_codigo IS NOT NULL AND pedido_codigo NOT IN ('', '0')
  AND public.is_televendas_operator_order((select auth.uid()), store_id, COALESCE(NULLIF(filial_codigo, ''), '1') || '|' || pedido_codigo)
);