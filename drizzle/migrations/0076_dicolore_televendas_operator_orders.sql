CREATE OR REPLACE FUNCTION public.is_televendas_operator_order(_user_id uuid, _store_id uuid, _order_key text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT NULLIF(btrim(_order_key), '') IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.erp_orders o
    JOIN public.stores s ON s.id = o.store_id AND s.slug = 'dicolore'
    JOIN public.store_users su ON su.store_id = o.store_id
    WHERE o.store_id = _store_id AND o.external_key = _order_key AND o.pedido_televendas
      AND su.user_id = _user_id AND su.is_active AND su.role = 'televendas'
      AND NULLIF(btrim(su.erp_code), '') IS NOT NULL
      AND NULLIF(btrim(o.televendas_codigo), '') IS NOT NULL
      AND COALESCE(NULLIF(ltrim(btrim(su.erp_code), '0'), ''), '0') = COALESCE(NULLIF(ltrim(btrim(o.televendas_codigo), '0'), ''), '0')
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_televendas_operator_order(uuid, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_televendas_operator_order(uuid, uuid, text) TO authenticated, service_role;

CREATE POLICY "ERP orders visible to issuing telesales operator"
ON public.erp_orders FOR SELECT TO authenticated
USING (pedido_televendas AND public.is_televendas_operator_order(auth.uid(), store_id, external_key));

CREATE POLICY "Invoices visible to issuing telesales operator"
ON public.customer_invoices FOR SELECT TO authenticated
USING (
  pedido_codigo IS NOT NULL AND pedido_codigo NOT IN ('', '0')
  AND public.is_televendas_operator_order(auth.uid(), store_id, COALESCE(NULLIF(filial_codigo, ''), '1') || '|' || pedido_codigo)
);

CREATE OR REPLACE FUNCTION public.can_read_erp_item(_user_id uuid, _store_id uuid, _order_key text, _item_customer text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 WITH identity AS (
 SELECT COALESCE((SELECT NULLIF(btrim(o.cliente_codigo),'') FROM public.erp_orders o WHERE o.store_id=_store_id AND o.external_key=_order_key LIMIT 1),NULLIF(btrim(_item_customer),'')) AS customer_code
 )
 SELECT public.is_platform_admin(_user_id) OR public.is_store_admin(_user_id,_store_id)
 OR EXISTS (SELECT 1 FROM identity i WHERE public.has_customer_portfolio_access(_user_id,_store_id,i.customer_code)
 OR EXISTS (SELECT 1 FROM public.customer_profiles cp WHERE cp.user_id=_user_id AND cp.store_id=_store_id AND NULLIF(btrim(cp.customer_code),'')=i.customer_code))
 OR EXISTS (SELECT 1 FROM public.customer_invoices nf JOIN public.stores s ON s.id=nf.store_id
 WHERE nf.store_id=_store_id AND s.slug='dicolore' AND nf.pedido_codigo NOT IN ('','0')
 AND (COALESCE(NULLIF(nf.filial_codigo,''),'1')||'|'||nf.pedido_codigo)=_order_key
 AND public.has_invoice_seller_access(_user_id,_store_id,nf.vendedor_codigo))
 OR public.is_televendas_operator_order(_user_id,_store_id,_order_key);
$function$;