CREATE OR REPLACE FUNCTION public.wishlist_in_scope(_user_id uuid, _store_id uuid, _profile_id uuid, _wish_user_id uuid, _whatsapp text, _email text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.is_platform_admin(_user_id) OR public.is_store_admin(_user_id, _store_id) THEN true
    WHEN NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = _store_id AND s.slug = 'dicolore') THEN true
    WHEN NOT EXISTS (
      SELECT 1 FROM public.store_users su
      WHERE su.user_id = _user_id AND su.store_id = _store_id AND su.is_active
        AND su.role IN ('vendedor', 'televendas')
    ) THEN true
    ELSE EXISTS (
      SELECT 1
      FROM public.store_users su
      JOIN public.customer_profiles cp ON cp.store_id = su.store_id
      WHERE su.user_id = _user_id AND su.store_id = _store_id AND su.is_active
        AND su.role IN ('vendedor', 'televendas')
        AND NULLIF(btrim(cp.seller_code), '') IS NOT NULL
        AND btrim(cp.seller_code) = ANY (SELECT btrim(c) FROM unnest(su.seller_codes) c)
        AND (
          (_profile_id IS NOT NULL AND cp.id = _profile_id)
          OR (_wish_user_id IS NOT NULL AND cp.user_id = _wish_user_id)
          OR (
            length(regexp_replace(coalesce(_whatsapp, ''), '\D', '', 'g')) >= 8
            AND right(regexp_replace(coalesce(cp.whatsapp, ''), '\D', '', 'g'), 8) = right(regexp_replace(_whatsapp, '\D', '', 'g'), 8)
          )
          OR (
            lower(btrim(coalesce(_email, ''))) ~ '^[0-9]+@dicolore\.cliente\.local$'
            AND btrim(cp.customer_code) = split_part(btrim(_email), '@', 1)
          )
        )
    )
  END
$$;

REVOKE EXECUTE ON FUNCTION public.wishlist_in_scope(uuid, uuid, uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wishlist_in_scope(uuid, uuid, uuid, uuid, text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Store staff view wishlist" ON public.product_wishlist;
CREATE POLICY "Store staff view wishlist" ON public.product_wishlist
FOR SELECT TO authenticated
USING (
  public.is_store_admin(auth.uid(), store_id) OR public.is_platform_admin(auth.uid())
  OR (
    (public.has_store_permission(auth.uid(), store_id, 'can_view_customers') OR public.has_store_permission(auth.uid(), store_id, 'can_view_wishlist'))
    AND public.wishlist_in_scope(auth.uid(), store_id, customer_profile_id, user_id, whatsapp, email)
  )
);

DROP POLICY IF EXISTS "Store staff update wishlist" ON public.product_wishlist;
CREATE POLICY "Store staff update wishlist" ON public.product_wishlist
FOR UPDATE TO authenticated
USING (
  public.is_store_admin(auth.uid(), store_id) OR public.is_platform_admin(auth.uid())
  OR (
    (public.has_store_permission(auth.uid(), store_id, 'can_view_customers') OR public.has_store_permission(auth.uid(), store_id, 'can_view_wishlist'))
    AND public.wishlist_in_scope(auth.uid(), store_id, customer_profile_id, user_id, whatsapp, email)
  )
)
WITH CHECK (
  public.is_store_admin(auth.uid(), store_id) OR public.is_platform_admin(auth.uid())
  OR (
    (public.has_store_permission(auth.uid(), store_id, 'can_view_customers') OR public.has_store_permission(auth.uid(), store_id, 'can_view_wishlist'))
    AND public.wishlist_in_scope(auth.uid(), store_id, customer_profile_id, user_id, whatsapp, email)
  )
);