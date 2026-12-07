ALTER POLICY "Titles visible through customer portfolio" ON public.customer_titles TO authenticated USING (
  EXISTS (SELECT 1 FROM public.stores s WHERE s.id = customer_titles.store_id AND s.slug <> 'dicolore')
  AND (store_id, cliente_codigo) IN (SELECT k.store_id, k.customer_code FROM public.portfolio_customer_keys(auth.uid()) k)
);
CREATE POLICY "DiColore titles follow sale representative" ON public.customer_titles FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.stores s WHERE s.id = customer_titles.store_id AND s.slug = 'dicolore')
  AND public.has_invoice_seller_access(auth.uid(), store_id, vendedor_codigo)
);
CREATE INDEX IF NOT EXISTS idx_customer_titles_store_seller ON public.customer_titles (store_id, vendedor_codigo);
COMMENT ON POLICY "DiColore titles follow sale representative" ON public.customer_titles IS 'DiColore titles and commission use the ERP title representative, never current customer portfolio. Own-customer/admin/manager policies are preserved.';