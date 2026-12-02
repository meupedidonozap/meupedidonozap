CREATE OR REPLACE FUNCTION public.dicolore_single_open_visit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
BEGIN
  IF NEW.checked_out_at IS NOT NULL
     OR NOT EXISTS (SELECT 1 FROM public.stores WHERE id = NEW.store_id AND slug = 'dicolore') THEN
    RETURN NEW;
  END IF;
  -- Serializa check-ins simultâneos do mesmo vendedor (dois toques ou dois aparelhos).
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.store_id::text || '|' || NEW.seller_user_id::text, 0));
  SELECT coalesce(nullif(c.name, ''), 'outro cliente') INTO v_name
    FROM public.customer_visits v
    LEFT JOIN public.customer_profiles c ON c.id = v.customer_profile_id
   WHERE v.store_id = NEW.store_id AND v.seller_user_id = NEW.seller_user_id AND v.checked_out_at IS NULL
   ORDER BY v.checked_in_at
   LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Você tem um check-in aberto em %. Finalize-o antes de iniciar outro.', v_name;
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.dicolore_single_open_visit() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER dicolore_single_open_visit
BEFORE INSERT ON public.customer_visits
FOR EACH ROW EXECUTE FUNCTION public.dicolore_single_open_visit();

CREATE INDEX IF NOT EXISTS customer_visits_open_by_seller_idx
  ON public.customer_visits (store_id, seller_user_id) WHERE checked_out_at IS NULL;