// Entrega pedidos DiColore "Liberado p/ Transmissão" em JSON para o integrador
// Python local (Gestor001A) e recebe a confirmação de gravação no ERP.
// Autenticação: header x-sync-token = TITLES_SYNC_TOKEN.
import { fillMissingDiscounts } from "../_shared/groupDiscounts.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { resolveExportProfile, resolveExternalExportProfile, usesUnifiedExternalFlow } from "../_shared/customerExportProfile.ts";
import { normalizeFrete, toDwCliente } from "../_shared/dwCliente.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const ALLOWED_SLUGS = new Set(["dicolore"]);
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function rate(kitUnit: number, comps: { quantity: number; fullPrice: number }[]): number[] {
  const target = r2(kitUnit);
  const w = comps.map((c) => (c.fullPrice > 0 ? c.fullPrice : 0) * c.quantity);
  const sum = w.reduce((a, b) => a + b, 0);
  const qSum = comps.reduce((a, c) => a + c.quantity, 0) || 1;
  let acc = 0;
  return comps.map((c, i) => {
    if (i === comps.length - 1) return r2(r2(target - acc) / c.quantity);
    const share = sum > 0 ? (w[i] / sum) * target : (c.quantity / qSum) * target;
    const u = r2(share / c.quantity);
    acc = r2(acc + u * c.quantity);
    return u;
  });
}

// Cadastro do cliente é a base; o pedido só completa o que estiver vazio no cadastro.
const pick = (base: any, fallback: any) => {
  const b = base == null ? "" : String(base).trim();
  if (b) return b;
  const f = fallback == null ? "" : String(fallback).trim();
  return f || null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const token = Deno.env.get("TITLES_SYNC_TOKEN");
  if (!token || req.headers.get("x-sync-token") !== token) return json({ error: "unauthorized" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const url = new URL(req.url);

  try {
    if (req.method === "GET") {
      const slug = url.searchParams.get("store_slug") || "dicolore";
      if (!ALLOWED_SLUGS.has(slug)) return json({ error: "store not allowed" }, 403);
      const limit = Math.min(Number(url.searchParams.get("limit") || 50), 200);
      const { data: store } = await admin.from("stores").select("id, slug, settings").eq("slug", slug).single();
      if (!store) return json({ error: "store not found" }, 404);
      // Só um integrador por vez: BAT local (padrão) ou API externa (settings.useExternalIntegrator).
      const external = (store.settings as any)?.useExternalIntegrator === true;
      const fromExternal = url.searchParams.get("source") === "externa";
      if (external !== fromExternal) return json({ orders: [], integrador_ativo: external ? "externo" : "bat" });
      const unified = usesUnifiedExternalFlow(slug, store.settings as any, fromExternal ? "externa" : "bat");

      const { data: orders, error } = await admin.from("orders")
        .select("id, order_number, customer, items, subtotal, discount, delivery_fee, total, observations, created_at, status, user_id")
        .eq("store_id", store.id).eq("status", "liberado_transmissao").is("erp_sent_at", null)
        .order("created_at", { ascending: true }).limit(limit);
      if (error) throw error;
      if (!orders?.length) return json({ orders: [] });

      // Produtos (comissão pela categoria, kits)
      const ids = new Set<string>();
      orders.forEach((o: any) => (o.items || []).forEach((i: any) => i.productId && ids.add(i.productId)));
      const { data: kits } = await admin.from("product_kit_items")
        .select("kit_product_id, component_product_id, quantity, sort_order").in("kit_product_id", [...ids]);
      (kits || []).forEach((k: any) => ids.add(k.component_product_id));
      const { data: prods } = await admin.from("products")
        .select("id, code, name, base_price, category_id, categories(commission_percent)").in("id", [...ids]);
      const pmap = new Map((prods || []).map((p: any) => [p.id, p]));
      const kitMap = new Map<string, any[]>();
      (kits || []).sort((a: any, b: any) => a.sort_order - b.sort_order).forEach((k: any) => {
        const arr = kitMap.get(k.kit_product_id) || [];
        arr.push(k); kitMap.set(k.kit_product_id, arr);
      });
      const commission = (pid: string) => Number(pmap.get(pid)?.categories?.commission_percent) || 0;

      // Perfis dos clientes — busca apenas os do lote (evita limite de 1000 linhas).
      // O cadastro do cliente é a BASE: seus dados prevalecem sobre o que foi gravado no pedido.
      const codes = new Set<string>(), docs = new Set<string>(), uids = new Set<string>();
      for (const o of orders as any[]) {
        const c = o.customer || {};
        const code = String(c.customerCode || "").trim(); if (code) codes.add(code);
        const raw = String(c.cpfCnpj || ""); const d = raw.replace(/\D/g, "");
        if (d) { docs.add(d); docs.add(raw.trim());
          if (d.length === 14) docs.add(`${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`);
          if (d.length === 11) docs.add(`${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}`); }
        if (o.user_id) uids.add(o.user_id);
      }
      const sel = unified ? "*" : "id, updated_at, user_id, customer_code, cpf_cnpj, name, whatsapp, cep, uf, city, neighborhood, address, number, complement, seller_code, price_table, ie, transportadora, transportadora_redespacho, frete_redespacho, frete_codigo";
      const qs = [] as any[];
      if (codes.size) qs.push(admin.from("customer_profiles").select(sel).eq("store_id", store.id).in("customer_code", [...codes]));
      if (docs.size) qs.push(admin.from("customer_profiles").select(sel).eq("store_id", store.id).in("cpf_cnpj", [...docs]));
      if (uids.size) qs.push(admin.from("customer_profiles").select(sel).eq("store_id", store.id).in("user_id", [...uids]));
      const results = await Promise.all(qs);
      for (const result of results) if (result.error) throw result.error;
      const profiles = results.flatMap((r: any) => r.data || []);

      // Televendas por nome (fallback quando o pedido não gravou o código)
      const { data: tvs } = await admin.from("store_users").select("name, erp_code, role, user_id")
        .eq("store_id", store.id).in("role", ["televendas", "vendedor"]);

      const out = orders.map((o: any) => {
        const c = o.customer || {};
        const cp = unified ? resolveExternalExportProfile(profiles, c) : resolveExportProfile(profiles, c, o.user_id);
        const lines: any[] = [];
        const exportItems = fillMissingDiscounts(o.items || [], (store.settings as any)?.discountRules || [],
          c.priceTable ?? cp?.price_table, c.noDiscount === true);
        for (const it of exportItems) {
          const disc = Number(it.discountPercent) || 0;
          const unit = r2((Number(it.price) || 0) * (1 - disc / 100));
          const qty = Number(it.quantity) || 0;
          const comps = kitMap.get(it.productId) || [];
          if (comps.length) {
            const cs = comps.map((k: any) => ({ k, quantity: Number(k.quantity) || 1, fullPrice: Number(pmap.get(k.component_product_id)?.base_price) || 0 }));
            const prices = rate(unit, cs);
            cs.forEach((x, i) => {
              const p = pmap.get(x.k.component_product_id);
              lines.push({ product_id: x.k.component_product_id, code: p?.code, name: p?.name, quantity: x.quantity * qty,
                unit_price: prices[i], table_price: Number(p?.base_price) || prices[i], commission_percent: commission(x.k.component_product_id), kit_code: it.code });
            });
          } else {
            lines.push({ product_id: it.productId, code: it.code, name: it.name, color: it.color || null, size: it.size || null,
              quantity: qty, unit_price: unit, table_price: Number(it.price) || unit, commission_percent: commission(it.productId) });
          }
        }
        // Agrupa pelo código (mesma regra do XML)
        const merged = new Map<string, any>();
        for (const l of lines) {
          const key = `${l.code}|${l.color || ""}|${l.size || ""}`;
          const m = merged.get(key);
          const cents = Math.round(l.unit_price * l.quantity * 100);
          if (m) { m.quantity += l.quantity; m._cents += cents; }
          else merged.set(key, { ...l, _cents: cents });
        }
        const items = [...merged.values()].map(({ _cents, ...l }) => ({
          ...l, total: _cents / 100, unit_price: l.quantity ? r2(_cents / 100 / l.quantity) : 0,
          commission_value: r2((_cents / 100) * (l.commission_percent / 100)),
        }));
        // Perfil ATUAL do operador decide: vendedor => pedido normal; televendas => exige código.
        const opName = String(c.televendasName || c.claimedName || c.ownerName || "").trim().toLowerCase();
        const op = (tvs || []).find((t: any) => opName && t.name?.trim().toLowerCase() === opName);
        const isTv = !!c.isTelevendas && (!op || op.role === "televendas");
        const tvCode = isTv ? (c.televendasErpCode || op?.erp_code || null) : null;
        return {
          id: o.id, order_number: o.order_number, created_at: o.created_at,
          ...(unified ? { cliente: cp ? toDwCliente(cp) : null } : {}),
          customer: {
            code: pick(cp?.customer_code, c.customerCode), name: pick(cp?.name, c.name),
            cpf_cnpj: String(pick(cp?.cpf_cnpj, c.cpfCnpj) || "").replace(/\D/g, ""), ie: pick(cp?.ie, c.ie),
            whatsapp: pick(cp?.whatsapp, c.whatsapp), cep: pick(cp?.cep, c.cep), uf: pick(cp?.uf, c.uf),
            city: pick(cp?.city, c.city), neighborhood: pick(cp?.neighborhood, c.neighborhood),
            address: pick(cp?.address, c.address), number: pick(cp?.number, c.number), complement: pick(cp?.complement, c.complement),
          },
          seller_code: pick(cp?.seller_code, c.sellerCode),
          price_table: cp?.price_table ?? c.priceTable ?? null,
          payment_forma_codigo: c.paymentFormaCodigo || null,
          payment_condicao_codigo: c.paymentCondicaoCodigo || null,
          payment_condicao_descricao: c.paymentCondicaoDescricao || null,
          transportadora: pick(cp?.transportadora, c.transportadora),
          transportadora_redespacho: pick(cp?.transportadora_redespacho, c.transportadoraRedespacho) || null,
          frete_redespacho: pick(cp?.frete_redespacho, null) ?? null,
          tipo_frete: normalizeFrete(cp?.frete_codigo ?? c.freteCodigo) || null,
          televendas: isTv, televendas_erp_code: tvCode,
          televendas_commission: isTv ? Number((store.settings as any)?.televendasCommission ?? 0.8) : null,
          header_commission: (() => {
            const tot = items.reduce((a: number, i: any) => a + i.total, 0);
            const com = items.reduce((a: number, i: any) => a + i.commission_value, 0);
            return tot > 0 ? Math.round((com / tot) * 100 * 10000) / 10000 : 0;
          })(),
          subtotal: Number(o.subtotal), discount: Number(o.discount), delivery_fee: Number(o.delivery_fee), total: Number(o.total),
          observations: o.observations || "", items,
        };
      });
      // Cliente PROSPECT (sem código do ERP) aguarda a integração do cadastro pelo admin.
      return json({ orders: out.filter((o: any) => unified ? Boolean(o.cliente?.id_mpz) : String(o.customer?.code || "").trim()) });
    }

    if (req.method === "POST") {
      const body = await req.json();
      const results = Array.isArray(body?.results) ? body.results : [body];
      const done: string[] = [];
      for (const r of results.slice(0, 200)) {
        if (!r?.order_id) continue;
        const { data: o } = await admin.from("orders").select("id, store_id, order_number, stores(slug)").eq("id", r.order_id).maybeSingle();
        if (!o || !ALLOWED_SLUGS.has((o as any).stores?.slug)) continue;
        // ERP responde "Pedido DW MPZ<n> já importado ... com o Código <cod>" quando o pedido
        // já existe lá (ex.: confirmação anterior perdida). Trata como sucesso com esse código.
        const errText = String(r.error || "");
        const already = r.ok === false
          ? errText.match(/MPZ\s*(\d+)\D[\s\S]{0,40}?importado[\s\S]{0,60}?C\S{0,3}digo\s+(\d+)/i)
          : null;
        if (already && String(already[1]) === String((o as any).order_number)) {
          r.ok = true; r.erp_order_code = already[2];
        }
        const patch: Record<string, unknown> = r.ok === false
          ? { erp_error: String(r.error || "erro").slice(0, 1000) }
          : { erp_order_code: String(r.erp_order_code || ""), erp_sent_at: new Date().toISOString(), erp_error: null,
              xml_downloaded_at: new Date().toISOString(), status: "confirmado" };
        const { error } = await admin.from("orders").update(patch).eq("id", r.order_id).is("erp_sent_at", null);
        if (!error) done.push(r.order_id);
      }
      return json({ ok: true, updated: done });
    }
    return json({ error: "method not allowed" }, 405);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
