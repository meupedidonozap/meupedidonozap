CREATE OR REPLACE FUNCTION public.store_connected_users(p_store_id uuid)
RETURNS TABLE(
  user_id uuid,
  name text,
  kind text,
  role text,
  customer_code text,
  connected_since timestamptz,
  last_activity timestamptz,
  session_count integer,
  user_agent text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL
     OR NOT (public.is_platform_admin(auth.uid()) OR public.is_store_admin(auth.uid(), p_store_id)) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH sess AS (
    SELECT s.user_id AS uid,
           min(s.created_at) AS since,
           max(greatest(s.created_at, s.updated_at, s.refreshed_at AT TIME ZONE 'UTC')) AS last_seen,
           count(*)::integer AS n,
           (array_agg(s.user_agent ORDER BY greatest(s.created_at, s.updated_at, s.refreshed_at AT TIME ZONE 'UTC') DESC)
              FILTER (WHERE s.user_agent IS NOT NULL))[1] AS agent
    FROM auth.sessions s
    WHERE s.not_after IS NULL OR s.not_after > now()
    GROUP BY s.user_id
  )
  SELECT se.uid,
         coalesce(nullif(btrim(su.name), ''), nullif(btrim(cp.name), ''), split_part(u.email, '@', 1))::text,
         (CASE WHEN sa.user_id IS NOT NULL THEN 'admin' WHEN su.user_id IS NOT NULL THEN 'equipe' ELSE 'cliente' END)::text,
         (CASE WHEN sa.user_id IS NOT NULL THEN 'admin' WHEN su.user_id IS NOT NULL THEN su.role ELSE 'cliente' END)::text,
         (CASE WHEN sa.user_id IS NULL AND su.user_id IS NULL THEN nullif(btrim(cp.customer_code), '') END)::text,
         se.since, se.last_seen, se.n, se.agent::text
  FROM sess se
  JOIN auth.users u ON u.id = se.uid
  LEFT JOIN LATERAL (
    SELECT a.user_id FROM public.store_admins a
    WHERE a.user_id = se.uid AND a.store_id = p_store_id LIMIT 1
  ) sa ON true
  LEFT JOIN LATERAL (
    SELECT x.user_id, x.name, x.role FROM public.store_users x
    WHERE x.user_id = se.uid AND x.store_id = p_store_id
    ORDER BY x.is_active DESC, x.created_at LIMIT 1
  ) su ON true
  LEFT JOIN LATERAL (
    SELECT c.user_id, c.name, c.customer_code FROM public.customer_profiles c
    WHERE c.user_id = se.uid AND c.store_id = p_store_id
    ORDER BY c.is_active DESC, c.created_at DESC LIMIT 1
  ) cp ON true
  WHERE sa.user_id IS NOT NULL OR su.user_id IS NOT NULL OR cp.user_id IS NOT NULL
  ORDER BY se.last_seen DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.store_connected_users(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_connected_users(uuid) TO authenticated, service_role;