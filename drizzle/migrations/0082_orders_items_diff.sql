ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS original_items jsonb,
  ADD COLUMN IF NOT EXISTS items_diff jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.orders.original_items IS 'Itens como gravados pela primeira vez (DiColore); mantido pelo trigger, nunca alterado depois.';
COMMENT ON COLUMN public.orders.items_diff IS 'Somente os produtos cuja quantidade difere entre o original e os itens atuais: [{code,name,orig,sent}]. Informativo.';

CREATE OR REPLACE FUNCTION public.order_items_diff(_orig jsonb, _cur jsonb, _log jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH lines AS (
    SELECT 'o' AS side, btrim(coalesce(i->>'code','')) AS code,
      btrim(coalesce(i->>'name','')) || coalesce(' (' || nullif(concat_ws(' / ', nullif(i->>'size',''), nullif(i->>'color','')), '') || ')', '') AS name,
      CASE WHEN (i->>'quantity') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (i->>'quantity')::numeric ELSE 0 END AS q
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_orig) = 'array' THEN _orig ELSE '[]'::jsonb END) i
    UNION ALL
    SELECT 'c', btrim(coalesce(i->>'code','')),
      btrim(coalesce(i->>'name','')) || coalesce(' (' || nullif(concat_ws(' / ', nullif(i->>'size',''), nullif(i->>'color','')), '') || ')', ''),
      CASE WHEN (i->>'quantity') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (i->>'quantity')::numeric ELSE 0 END
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_cur) = 'array' THEN _cur ELSE '[]'::jsonb END) i
    UNION ALL
    SELECT 'l', btrim(coalesce(i->>'code','')), btrim(coalesce(i->>'name','')),
      CASE WHEN (i->>'requested') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (i->>'requested')::numeric ELSE 0 END
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_log) = 'array' THEN _log ELSE '[]'::jsonb END) i
  ), g AS (
    SELECT coalesce(nullif(code, ''), name) AS k, max(code) AS code,
      coalesce(max(name) FILTER (WHERE side = 'c'), max(name) FILTER (WHERE side = 'o'), max(name)) AS name,
      greatest(coalesce(sum(q) FILTER (WHERE side = 'o'), 0), coalesce(max(q) FILTER (WHERE side = 'l'), 0)) AS orig,
      coalesce(sum(q) FILTER (WHERE side = 'c'), 0) AS sent
    FROM lines GROUP BY 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'orig', orig, 'sent', sent) ORDER BY name, code), '[]'::jsonb)
  FROM g WHERE orig <> sent AND k <> '';
$$;

CREATE OR REPLACE FUNCTION public.orders_items_diff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = NEW.store_id AND slug = 'dicolore') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.original_items := coalesce(NEW.items, '[]'::jsonb);
  ELSE
    NEW.original_items := coalesce(OLD.original_items, OLD.items, '[]'::jsonb);
  END IF;
  NEW.items_diff := public.order_items_diff(NEW.original_items, NEW.items, NEW.stock_log);
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.orders_items_diff() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_items_diff ON public.orders;
CREATE TRIGGER trg_orders_items_diff BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_items_diff();