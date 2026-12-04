COMMENT ON COLUMN public.orders.items_diff IS 'Somente itens que o sistema removeu ou diminuiu ao recalcular um pedido salvo em edição (stock_log): [{code,name,orig,sent}]. Edições manuais não entram. Informativo.';
COMMENT ON COLUMN public.orders.original_items IS 'Itens como gravados pela primeira vez (DiColore); mantido pelo trigger. Não é mais usado no Log do pedido.';

CREATE OR REPLACE FUNCTION public.order_items_diff(_orig jsonb, _cur jsonb, _log jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH lg AS (
    SELECT coalesce(nullif(btrim(coalesce(i->>'code','')), ''), btrim(coalesce(i->>'name',''))) AS k,
      max(btrim(coalesce(i->>'code',''))) AS code, max(btrim(coalesce(i->>'name',''))) AS name,
      max(CASE WHEN (i->>'requested') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (i->>'requested')::numeric ELSE 0 END) AS orig
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_log) = 'array' THEN _log ELSE '[]'::jsonb END) i
    GROUP BY 1
  ), cur AS (
    SELECT coalesce(nullif(btrim(coalesce(i->>'code','')), ''),
        btrim(coalesce(i->>'name','')) || coalesce(' (' || nullif(concat_ws(' / ', nullif(i->>'size',''), nullif(i->>'color','')), '') || ')', '')) AS k,
      sum(CASE WHEN (i->>'quantity') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (i->>'quantity')::numeric ELSE 0 END) AS sent
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_cur) = 'array' THEN _cur ELSE '[]'::jsonb END) i
    GROUP BY 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('code', lg.code, 'name', lg.name, 'orig', lg.orig, 'sent', coalesce(cur.sent, 0)) ORDER BY lg.name, lg.code), '[]'::jsonb)
  FROM lg LEFT JOIN cur ON cur.k = lg.k
  WHERE lg.k <> '' AND coalesce(cur.sent, 0) < lg.orig;
$$;

ALTER TABLE public.orders DISABLE TRIGGER USER;
UPDATE public.orders SET items_diff = public.order_items_diff(original_items, items, stock_log)
  WHERE items_diff <> '[]'::jsonb;
ALTER TABLE public.orders ENABLE TRIGGER USER;