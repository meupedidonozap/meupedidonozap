-- Conta antiga de cliente DiColore: e-mail próprio, sem código ERP e sem papel de equipe em nenhuma loja.
CREATE OR REPLACE FUNCTION public.dicolore_legacy_customer(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = _user_id
      AND lower(coalesce(u.email, '')) NOT LIKE '%@dicolore.cliente.local'
      AND NOT EXISTS (SELECT 1 FROM public.platform_admins a WHERE a.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.store_admins a WHERE a.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.store_users a WHERE a.user_id = u.id)
      -- Cadastro com código ERP ligado a esta conta continua valendo até ser migrado para o acesso por código.
      AND NOT EXISTS (
        SELECT 1 FROM public.customer_profiles cp JOIN public.stores s ON s.id = cp.store_id AND s.slug = 'dicolore'
        WHERE cp.user_id = u.id AND btrim(coalesce(cp.customer_code, '')) ~ '^[0-9]+$')
      AND (
        EXISTS (
          SELECT 1 FROM public.customer_profiles cp JOIN public.stores s ON s.id = cp.store_id AND s.slug = 'dicolore'
          WHERE cp.user_id = u.id)
        OR lower(u.email) LIKE '%+dicolore@%'
        OR NOT EXISTS (SELECT 1 FROM public.customer_profiles cp WHERE cp.user_id = u.id)
      )
  );
$$;
REVOKE ALL ON FUNCTION public.dicolore_legacy_customer(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dicolore_legacy_customer(uuid) TO service_role;

-- Só responde sobre a própria conta de quem pergunta.
CREATE OR REPLACE FUNCTION public.dicolore_legacy_customer_account()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT auth.uid() IS NOT NULL AND public.dicolore_legacy_customer(auth.uid());
$$;
REVOKE ALL ON FUNCTION public.dicolore_legacy_customer_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dicolore_legacy_customer_account() TO authenticated, service_role;