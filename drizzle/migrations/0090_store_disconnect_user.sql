CREATE OR REPLACE FUNCTION public.store_disconnect_user(p_store_id uuid, p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_platform boolean;
  v_count integer;
BEGIN
  IF v_caller IS NULL OR p_store_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  v_platform := public.is_platform_admin(v_caller);
  IF NOT (v_platform OR public.is_store_admin(v_caller, p_store_id)) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = v_caller THEN
    RAISE EXCEPTION 'Você não pode desconectar a si mesmo por aqui.' USING ERRCODE = 'P0001';
  END IF;
  IF public.is_platform_admin(p_user_id) THEN
    RAISE EXCEPTION 'Esta pessoa não pode ser desconectada por aqui.' USING ERRCODE = 'P0001';
  END IF;
  IF public.is_store_admin(p_user_id, p_store_id) AND NOT v_platform THEN
    RAISE EXCEPTION 'Administradores só podem ser desconectados pela plataforma.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT (
    public.is_store_admin(p_user_id, p_store_id)
    OR EXISTS (SELECT 1 FROM public.store_users x WHERE x.user_id = p_user_id AND x.store_id = p_store_id)
    OR EXISTS (SELECT 1 FROM public.customer_profiles c WHERE c.user_id = p_user_id AND c.store_id = p_store_id)
  ) THEN
    RAISE EXCEPTION 'Esta pessoa não pertence a esta loja.' USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM auth.sessions s WHERE s.user_id = p_user_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.store_disconnect_user(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_disconnect_user(uuid, uuid) TO authenticated, service_role;