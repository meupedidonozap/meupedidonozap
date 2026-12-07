CREATE OR REPLACE FUNCTION public.title_sale_representative_keys(_user_id uuid)
RETURNS TABLE(store_id uuid, seller_code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT su.store_id, COALESCE(NULLIF(ltrim(btrim(c), '0'), ''), '0')
  FROM public.store_users su
  JOIN public.stores s ON s.id = su.store_id AND s.slug = 'dicolore'
  CROSS JOIN LATERAL unnest(su.seller_codes) c
  WHERE su.user_id = _user_id AND su.is_active AND su.role IN ('vendedor', 'televendas') AND NULLIF(btrim(c), '') IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.title_sale_representative_keys(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.title_sale_representative_keys(uuid) TO authenticated, service_role;
ALTER POLICY "DiColore titles follow sale representative" ON public.customer_titles TO authenticated USING (
  NULLIF(btrim(vendedor_codigo), '') IS NOT NULL
  AND (store_id, COALESCE(NULLIF(ltrim(btrim(vendedor_codigo), '0'), ''), '0')) IN (
    SELECT k.store_id, k.seller_code FROM public.title_sale_representative_keys(auth.uid()) k
  )
);