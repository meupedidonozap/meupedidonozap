import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { unzipSync } from "npm:fflate@0.8.2";
import { z } from "npm:zod@3.23.8";
import { ERP_CANCEL_REASON, siteOrdersToCancel } from "./missingOrders.ts";
import { cleanOrderCodes, unknownOrderCodes } from "./unknownOrders.ts";
import { applyCancelledInvoice, isCancelledInvoice, NF_CANCEL_REASON, ordersCancelledByInvoice } from "./cancelledInvoices.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const str = z.union([z.string(), z.number()]).nullish().transform((v) => (v == null ? "" : String(v).trim()));
const num = z.union([z.string(), z.number()]).nullish().transform((v) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
});
const date = z.string().nullish().transform((v) => {
  const d = (v || "").slice(0, 10);
  return !d || d.startsWith("0001") ? null : d;
});

const TitleSchema = z.object({
  filial_codigo: str, vendedor_codigo: str, cliente_codigo: str, codigo: str,
  nota_fiscal_numero: str, nota_fiscal_serie: str, parcela: str, pedido_codigo: str,
  valor_total: num, valor_pago: num, valor_saldo: num, valor_comissao: num,
  juros: num, valor_juros: num, valor_pago_liquido: z.union([z.string(), z.number()]).nullish(),
  data_emissao: date, data_vencimento: date, data_quitacao: date, status: str,
});
const BoletoSchema = z.object({
  filial_codigo: str, nota: str, serie: str, parcela: str,
  arquivo_base64: z.string().min(10),
});
const InvoiceSchema = z.object({
  numero: str, serie: str, filial_codigo: str, valor_total_nota_fiscal: num,
  pedido_codigo: str, vendedor_codigo: str, mensagem_nota_fiscal: str,
  data_emissao: date, cliente_codigo: str, valor_total_ipi: num,
  valor_total_st: num, valor_total_icms: num, tipo_frete: str,
  chave_nfe: str, data_entrega: date, transportadora_codigo: str,
  peso_total_liquido: num, peso_total_bruto: num, base_icms: num,
  base_st: num, valor_total_frete: num, valor_total_seguro: num,
  valor_total_desconto: num, valor_total_produtos: num,
  valor_total_despesas: num, status: str, condicao_pagamento_codigo: str,
  total_quantidade_un_1_faturada: num,
});
const OrderSchema = z.object({
  codigo: str, codigo_importacao: str, filial_codigo: str, cliente_codigo: str, vendedor_codigo: str,
  tabela_preco_codigo: str, condicao_pagamento_codigo: str, operacao_codigo: str, observacao_comercial: str,
  data_emissao: date, data_entrega: date, data_faturamento: date,
  valor_total_com_impostos: num, valor_total_desconto: num, valor_total_faturado: num, total_quantidade_un_1: num,
  status: str, ordem_faturamento: str, nota_fiscal_numero: str, pedido_origem: str,
}).passthrough();
const OrderItemSchema = z.object({
  codigo: str, pedido_codigo_importacao: str, filial_codigo: str, cliente_codigo: str,
  produto_codigo: str, produto_descricao: str,
  quantidade_un_1: num, quantidade_un_1_faturada: num, valor_unitario_venda: num,
  valor_total_com_impostos: num, percentual_total_descontos: num, status: str,
}).passthrough();
const InvoiceItemSchema = z.object({
  nota_fiscal_numero: str, nota_fiscal_serie: str, filial_codigo: str, produto_codigo: str,
  valor_total_faturamento: num, quantidade_total_faturamento: num, valor_unitario_faturamento: num,
  comissao_valor: num, cfop: str,
}).passthrough();
const BodySchema = z.object({
  store_slug: z.string().min(1).max(100),
  titles: z.array(TitleSchema).max(5000).default([]),
  boletos: z.array(BoletoSchema).max(500).default([]),
  invoices: z.array(InvoiceSchema).max(5000).default([]),
  orders: z.array(OrderSchema).max(5000).default([]),
  order_items: z.array(OrderItemSchema).max(10000).default([]),
  invoice_items: z.array(InvoiceItemSchema).max(10000).default([]),
});

/** Chave única: filial|nota|serie+parcela (mesmo formato da coluna parcela da view). */
const keyOf = (filial: string, codigo: string, parcela: string) => `${filial || "1"}|${codigo}|${parcela}`;
const invoiceKeyOf = (filial: string, numero: string, serie: string) => `${filial || "1"}|${numero}|${serie}`;
/** Pedido ERP: filial|pedcod (codigo_importacao) — estável mesmo quando o número do Zap muda. */
const orderKeyOf = (filial: string, pedcod: string) => `${filial || "1"}|${pedcod}`;

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** O ERP guarda o PDF compactado em ZIP (assinatura PK). Extrai o primeiro .pdf. */
function extractPdf(raw: Uint8Array): { name: string; bytes: Uint8Array } {
  if (raw[0] === 0x50 && raw[1] === 0x4b) {
    const files = unzipSync(raw);
    const name = Object.keys(files).find((n) => n.toLowerCase().endsWith(".pdf")) || Object.keys(files)[0];
    if (!name) throw new Error("ZIP vazio");
    return { name, bytes: files[name] };
  }
  return { name: "boleto.pdf", bytes: raw };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const token = Deno.env.get("TITLES_SYNC_TOKEN");
  if (!token || req.headers.get("x-sync-token") !== token) return json({ error: "Não autorizado" }, 401);

  let body;
  let raw: any;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  // Lista de códigos ERP que ainda precisam de OF/NF (monitor consulta por código, rápido).
  if (raw?.action === "pending_order_codes" && typeof raw.store_slug === "string") {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: st } = await sb.from("stores").select("id").eq("slug", raw.store_slug).maybeSingle();
    if (!st) return json({ error: "Loja não encontrada" }, 404);
    const days = Math.min(Math.max(Number(raw.days) || 30, 1), 120);
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    // Prioridade: pedidos transmitidos pelo site (mais recentes primeiro), depois os demais do ERP.
    const codes = new Set<string>();
    const { data: sent, error: e2 } = await sb.from("orders")
      .select("erp_order_code").eq("store_id", st.id).not("erp_order_code", "is", null)
      .neq("status", "cancelado").gte("erp_sent_at", since).order("erp_sent_at", { ascending: false }).limit(500);
    if (e2) return json({ error: e2.message }, 500);
    const finished = new Set<string>();
    const sentCodes = (sent || []).map((r: any) => String(r.erp_order_code || "").trim()).filter((c) => /^\d+$/.test(c));
    if (sentCodes.length) {
      const { data: done } = await sb.from("erp_orders").select("codigo_importacao")
        .eq("store_id", st.id).eq("status", "F").not("nota_fiscal_numero", "is", null)
        .in("codigo_importacao", sentCodes);
      for (const d of done || []) finished.add(String(d.codigo_importacao));
    }
    for (const c of sentCodes) if (!finished.has(c)) codes.add(c);
    const priority = codes.size;
    const { data: pend, error: e1 } = await sb.from("erp_orders")
      .select("codigo_importacao, codigo").eq("store_id", st.id)
      .or("nota_fiscal_numero.is.null,status.neq.F").neq("status", "C").gte("data_emissao", since)
      .order("data_emissao", { ascending: false }).limit(2000);
    if (e1) return json({ error: e1.message }, 500);
    for (const r of pend || []) { const c = String(r.codigo_importacao || r.codigo || "").trim(); if (/^\d+$/.test(c)) codes.add(c); }
    return json({ ok: true, codes: [...codes], priority });
  }

  // Pedidos emitidos direto no ERP: o monitor manda os códigos recentes e recebe os que ainda não estão aqui.
  if (raw?.action === "unknown_order_codes" && typeof raw.store_slug === "string" && Array.isArray(raw.codes)) {
    const asked = cleanOrderCodes(raw.codes);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: st } = await sb.from("stores").select("id").eq("slug", raw.store_slug).maybeSingle();
    if (!st) return json({ error: "Loja não encontrada" }, 404);
    const known: string[] = [];
    for (let i = 0; i < asked.length; i += 200) {
      const { data, error } = await sb.from("erp_orders").select("codigo_importacao")
        .eq("store_id", st.id).in("codigo_importacao", asked.slice(i, i + 200));
      if (error) return json({ error: error.message }, 500);
      for (const r of data || []) known.push(String(r.codigo_importacao));
    }
    return json({ ok: true, codes: unknownOrderCodes(asked, known), asked: asked.length });
  }

  // Pedidos que a view do ERP não retorna mais (excluídos/cancelados lá) são apagados da plataforma com seus itens.
  if (raw?.action === "mark_missing_orders" && typeof raw.store_slug === "string" && Array.isArray(raw.codes)) {
    const codes = [...new Set(raw.codes.map((c: unknown) => String(c ?? "").trim()).filter((c: string) => /^\d{1,12}$/.test(c)))].slice(0, 500) as string[];
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: st } = await sb.from("stores").select("id").eq("slug", raw.store_slug).maybeSingle();
    if (!st) return json({ error: "Loja não encontrada" }, 404);
    if (!codes.length) return json({ ok: true, marked: 0 });
    const { data, error } = await sb.from("erp_orders").delete()
      .eq("store_id", st.id).in("codigo_importacao", codes).neq("status", "F").select("external_key");
    if (error) return json({ error: error.message }, 500);
    const keys = (data || []).map((r: { external_key: string }) => r.external_key);
    if (keys.length) await sb.from("erp_order_items").delete().eq("store_id", st.id).in("order_key", keys);
    // O pedido do site que originou esse código também sai das listas: fica cancelado (libera a reserva de estoque).
    const { data: kept } = await sb.from("erp_orders").select("codigo_importacao").eq("store_id", st.id).in("codigo_importacao", codes);
    const { data: site, error: e3 } = await sb.from("orders").select("id, erp_order_code, status, erp_sent_at")
      .eq("store_id", st.id).in("erp_order_code", codes);
    if (e3) return json({ error: e3.message }, 500);
    const cancelIds = siteOrdersToCancel(codes, (kept || []).map((r: any) => String(r.codigo_importacao)), site || []);
    let cancelled = 0;
    if (cancelIds.length) {
      const { data: done, error: e4 } = await sb.from("orders").update({ status: "cancelado", erp_error: ERP_CANCEL_REASON })
        .in("id", cancelIds).neq("status", "cancelado").select("id");
      if (e4) return json({ error: e4.message }, 500);
      cancelled = (done || []).length;
    }
    return json({ ok: true, marked: keys.length, deleted: keys.length, cancelled });
  }

  // Notas canceladas no ERP somem da view; remove do MPZ as notas do período que não vieram mais (vale p/ todos vendedores/televendas).
  if (raw?.action === "reconcile_invoices" && typeof raw.store_slug === "string" && Array.isArray(raw.keys)) {
    const de = String(raw.de || ""), ate = String(raw.ate || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(ate)) return json({ error: "Período inválido" }, 400);
    const present = new Set(raw.keys.map((k: unknown) => String(k ?? "")));
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: st } = await sb.from("stores").select("id").eq("slug", raw.store_slug).maybeSingle();
    if (!st) return json({ error: "Loja não encontrada" }, 404);
    // Proteção: lista vazia nunca apaga (falha de leitura no ERP).
    if (!present.size) return json({ ok: true, removed: 0 });
    const stale: string[] = [];
    for (let f = 0; ; f += 1000) {
      const { data, error } = await sb.from("customer_invoices").select("id, external_key")
        .eq("store_id", st.id).gte("data_emissao", de).lte("data_emissao", ate).range(f, f + 999);
      if (error) return json({ error: error.message }, 500);
      for (const r of data || []) if (!present.has(r.external_key)) stale.push(r.id);
      if (!data || data.length < 1000) break;
    }
    for (let i = 0; i < stale.length; i += 200) {
      const { error } = await sb.from("customer_invoices").delete().in("id", stale.slice(i, i + 200));
      if (error) return json({ error: error.message, removed: i }, 500);
    }
    return json({ ok: true, removed: stale.length });
  }

  {
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
    body = parsed.data;
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: store } = await supabase.from("stores").select("id").eq("slug", body.store_slug).maybeSingle();
  if (!store) return json({ error: "Loja não encontrada" }, 404);

  // 1) Títulos
  let titlesUpserted = 0;
  const rows = body.titles.map((t) => {
    const paid = t.status.toUpperCase() === "PAGO";
    const juros = Math.max(t.valor_juros || t.juros || 0, 0);
    const liqRaw = Number(t.valor_pago_liquido);
    // Líquido = valor pago sem juros, nunca acima do valor do título.
    const liquido = paid
      ? Math.min(Number.isFinite(liqRaw) && t.valor_pago_liquido != null ? liqRaw : Math.max(t.valor_pago - juros, 0), t.valor_total || Infinity)
      : null;
    return {
    store_id: store.id,
    valor_juros: juros,
    valor_pago_liquido: liquido,
    external_key: keyOf(t.filial_codigo, t.codigo, t.parcela),
    filial_codigo: t.filial_codigo, vendedor_codigo: t.vendedor_codigo, cliente_codigo: t.cliente_codigo,
    codigo: t.codigo, nota_fiscal_numero: t.nota_fiscal_numero, nota_fiscal_serie: t.nota_fiscal_serie,
    parcela: t.parcela, pedido_codigo: t.pedido_codigo,
    valor_total: t.valor_total, valor_pago: t.valor_pago,
    valor_saldo: t.status.toUpperCase() === "PAGO" ? 0 : Math.max(t.valor_total - t.valor_pago, 0),
    valor_comissao: t.valor_comissao,
    data_emissao: t.data_emissao, data_vencimento: t.data_vencimento, data_quitacao: t.data_quitacao,
    status: (t.status || "ABERTO").toUpperCase(),
  };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await supabase.from("customer_titles").upsert(chunk, { onConflict: "store_id,external_key" });
    if (error) return json({ error: `Falha ao gravar títulos: ${error.message}`, titlesUpserted }, 500);
    titlesUpserted += chunk.length;
  }

  // 2) Notas fiscais
  let invoicesUpserted = 0;
  const invoiceRows = body.invoices.map((invoice) => ({
    store_id: store.id,
    external_key: invoiceKeyOf(invoice.filial_codigo, invoice.numero, invoice.serie),
    numero: invoice.numero,
    serie: invoice.serie,
    filial_codigo: invoice.filial_codigo,
    valor_total_nota_fiscal: invoice.valor_total_nota_fiscal,
    pedido_codigo: invoice.pedido_codigo,
    vendedor_codigo: invoice.vendedor_codigo,
    mensagem_nota_fiscal: invoice.mensagem_nota_fiscal || null,
    data_emissao: invoice.data_emissao,
    cliente_codigo: invoice.cliente_codigo,
    valor_total_ipi: invoice.valor_total_ipi,
    valor_total_st: invoice.valor_total_st,
    valor_total_icms: invoice.valor_total_icms,
    tipo_frete: invoice.tipo_frete || null,
    chave_nfe: invoice.chave_nfe || null,
    data_entrega: invoice.data_entrega,
    transportadora_codigo: invoice.transportadora_codigo || null,
    peso_total_liquido: invoice.peso_total_liquido,
    peso_total_bruto: invoice.peso_total_bruto,
    base_icms: invoice.base_icms,
    base_st: invoice.base_st,
    valor_total_frete: invoice.valor_total_frete,
    valor_total_seguro: invoice.valor_total_seguro,
    valor_total_desconto: invoice.valor_total_desconto,
    valor_total_produtos: invoice.valor_total_produtos,
    valor_total_despesas: invoice.valor_total_despesas,
    status: invoice.status,
    condicao_pagamento_codigo: invoice.condicao_pagamento_codigo || null,
    total_quantidade_un_1_faturada: invoice.total_quantidade_un_1_faturada,
  }));
  // NF cancelada (status 101) não é faturamento: sai do MPZ (resultados, notas, itens) e cancela o pedido que a gerou.
  const cancelledInvoices = invoiceRows.filter((r) => isCancelledInvoice(r.status));
  const validInvoices = invoiceRows.filter((r) => !isCancelledInvoice(r.status));
  for (let i = 0; i < validInvoices.length; i += 500) {
    const chunk = validInvoices.slice(i, i + 500);
    const { error } = await supabase.from("customer_invoices").upsert(chunk, { onConflict: "store_id,external_key" });
    if (error) return json({ error: `Falha ao gravar notas fiscais: ${error.message}`, invoicesUpserted }, 500);
    invoicesUpserted += chunk.length;
  }
  let invoicesCancelled = 0, ordersCancelledByNf = 0;
  if (cancelledInvoices.length) {
    const keys = cancelledInvoices.map((r) => r.external_key);
    for (let i = 0; i < keys.length; i += 200) {
      const part = keys.slice(i, i + 200);
      const { error: e1 } = await supabase.from("customer_invoice_items").delete().eq("store_id", store.id).in("invoice_key", part);
      if (e1) return json({ error: `Falha ao remover itens de NF cancelada: ${e1.message}` }, 500);
      const { data, error } = await supabase.from("customer_invoices").delete().eq("store_id", store.id).in("external_key", part).select("id");
      if (error) return json({ error: `Falha ao remover NF cancelada: ${error.message}` }, 500);
      invoicesCancelled += (data || []).length;
    }
    // Pedido refaturado (tem outra NF válida) continua valendo.
    const pedidos = [...new Set(cancelledInvoices.map((r) => r.pedido_codigo).filter((p) => p && p !== "0"))];
    const validKeys: string[] = [];
    for (let i = 0; i < pedidos.length; i += 200) {
      const { data, error } = await supabase.from("customer_invoices").select("filial_codigo, pedido_codigo")
        .eq("store_id", store.id).in("pedido_codigo", pedidos.slice(i, i + 200));
      if (error) return json({ error: `Falha ao conferir notas do pedido: ${error.message}` }, 500);
      for (const d of data || []) validKeys.push(orderKeyOf(d.filial_codigo, d.pedido_codigo));
    }
    const toCancel = ordersCancelledByInvoice(cancelledInvoices, validKeys);
    for (const [key, nf] of toCancel) {
      const { data, error } = await supabase.from("erp_orders").update({ status: "C", nota_fiscal_numero: null, nf_cancelada: nf })
        .eq("store_id", store.id).eq("external_key", key).select("id");
      if (error) return json({ error: `Falha ao cancelar pedido da NF cancelada: ${error.message}` }, 500);
      ordersCancelledByNf += (data || []).length;
    }
    const codes = [...toCancel.keys()].map((k) => k.split("|")[1]);
    for (let i = 0; i < codes.length; i += 200) {
      const { error } = await supabase.from("orders").update({ status: "cancelado", erp_error: NF_CANCEL_REASON })
        .eq("store_id", store.id).in("erp_order_code", codes.slice(i, i + 200)).not("status", "in", "(cancelado,orcamento)");
      if (error) console.error("NF cancelada: pedido do site não cancelado", error.message);
    }
  }

  // 3) Boletos
  let boletosSaved = 0;
  const boletoErrors: string[] = [];
  for (const b of body.boletos) {
    const key = keyOf(b.filial_codigo, b.nota, `${b.serie}${b.parcela}`);
    try {
      const { data: title } = await supabase.from("customer_titles").select("id")
        .eq("store_id", store.id).eq("external_key", key).maybeSingle();
      if (!title) { boletoErrors.push(`${key}: título não encontrado`); continue; }
      const pdf = extractPdf(b64ToBytes(b.arquivo_base64));
      const { error } = await supabase.from("customer_title_boletos").upsert({
        title_id: title.id, file_name: pdf.name, pdf_base64: bytesToB64(pdf.bytes),
      });
      if (error) throw error;
      await supabase.from("customer_titles").update({ has_boleto: true }).eq("id", title.id).neq("status", "PAGO");
      boletosSaved++;
    } catch (e) {
      boletoErrors.push(`${key}: ${(e as Error).message}`);
    }
  }

  // 4) Pedidos do ERP (vw_mpz_pedido)
  let ordersUpserted = 0;
  const orderRows = body.orders.map((o) => ({
    store_id: store.id,
    external_key: orderKeyOf(o.filial_codigo, o.codigo_importacao || o.codigo),
    codigo: o.codigo, codigo_importacao: o.codigo_importacao || o.codigo,
    filial_codigo: o.filial_codigo, cliente_codigo: o.cliente_codigo, vendedor_codigo: o.vendedor_codigo,
    tabela_preco_codigo: o.tabela_preco_codigo || null,
    condicao_pagamento_codigo: o.condicao_pagamento_codigo || null,
    operacao_codigo: o.operacao_codigo || null,
    observacao: o.observacao_comercial || null,
    data_emissao: o.data_emissao, data_entrega: o.data_entrega, data_faturamento: o.data_faturamento,
    valor_total: o.valor_total_com_impostos, valor_desconto: o.valor_total_desconto,
    valor_faturado: o.valor_total_faturado, quantidade_total: o.total_quantidade_un_1,
    status: ["N", "S", "F"].includes(o.status.toUpperCase()) ? o.status.toUpperCase() : "N",
    ordem_faturamento: o.ordem_faturamento || null,
    nota_fiscal_numero: o.nota_fiscal_numero && o.nota_fiscal_numero !== "0" ? o.nota_fiscal_numero : null,
    pedido_origem: o.pedido_origem || null,
    // pe001.pedtelven / pe001.pedotvcod (enviados pelo script local)
    ...((o as any).pedido_televendas !== undefined ? {
      pedido_televendas: String((o as any).pedido_televendas || "").trim().toUpperCase() === "S" || (o as any).pedido_televendas === true,
      televendas_codigo: String((o as any).televendas_codigo ?? "").trim().replace(/^0+(?=\d)/, "") || null,
    } : {}),
  }));
  // O ERP às vezes devolve um código interno (não numérico) no lugar do parceiro: usa o cliente do pedido do site.
  const badCodes = orderRows.filter((r) => !/^\d+$/.test(String(r.cliente_codigo || "").trim()));
  if (badCodes.length) {
    const nums = [...new Set(badCodes.flatMap((r) => [r.codigo_importacao, r.codigo]).filter(Boolean).map(String))];
    const byErp = new Map<string, string>(), byNum = new Map<string, string>();
    for (let i = 0; i < nums.length; i += 200) {
      const part = nums.slice(i, i + 200);
      const { data: a } = await supabase.from("orders").select("erp_order_code, customer").eq("store_id", store.id).in("erp_order_code", part);
      (a || []).forEach((o: any) => { const c = String(o.customer?.customerCode || "").trim(); if (/^\d+$/.test(c)) byErp.set(String(o.erp_order_code), c); });
      const ints = part.filter((n) => /^\d{1,9}$/.test(n)).map(Number);
      if (ints.length) {
        const { data: b } = await supabase.from("orders").select("order_number, customer").eq("store_id", store.id).in("order_number", ints);
        (b || []).forEach((o: any) => { const c = String(o.customer?.customerCode || "").trim(); if (/^\d+$/.test(c)) byNum.set(String(o.order_number), c); });
      }
    }
    for (const r of badCodes) {
      const c = byErp.get(String(r.codigo_importacao)) || byNum.get(String(r.codigo));
      if (c) r.cliente_codigo = c;
    }
  }
  // Pedido com NF cancelada continua cancelado quando a view o devolve só com a OF; uma NF nova o reabre.
  const cancelledNf = new Map<string, string>();
  const orderKeys = orderRows.map((r) => r.external_key);
  for (let i = 0; i < orderKeys.length; i += 300) {
    const { data, error } = await supabase.from("erp_orders").select("external_key, nf_cancelada")
      .eq("store_id", store.id).not("nf_cancelada", "is", null).in("external_key", orderKeys.slice(i, i + 300));
    if (error) return json({ error: `Falha ao conferir NFs canceladas: ${error.message}` }, 500);
    for (const d of data || []) cancelledNf.set(d.external_key, d.nf_cancelada);
  }
  const finalOrderRows = orderRows.map((r) => applyCancelledInvoice(r, cancelledNf.get(r.external_key)));
  for (let i = 0; i < finalOrderRows.length; i += 500) {
    const chunk = finalOrderRows.slice(i, i + 500);
    const { error } = await supabase.from("erp_orders").upsert(chunk, { onConflict: "store_id,external_key" });
    if (error) return json({ error: `Falha ao gravar pedidos: ${error.message}`, ordersUpserted }, 500);
    ordersUpserted += chunk.length;
  }

  // 5) Itens dos pedidos (vw_mpz_pedido_item) — substitui todos os itens de cada pedido recebido
  let orderItemsSaved = 0;
  if (body.order_items.length) {
    const itemRows = body.order_items.map((it) => ({
      store_id: store.id,
      order_key: orderKeyOf(it.filial_codigo, it.pedido_codigo_importacao || it.codigo),
      cliente_codigo: it.cliente_codigo,
      produto_codigo: it.produto_codigo, produto_descricao: it.produto_descricao || null,
      quantidade: it.quantidade_un_1, quantidade_faturada: it.quantidade_un_1_faturada,
      valor_unitario: it.valor_unitario_venda, valor_total: it.valor_total_com_impostos,
      percentual_desconto: it.percentual_total_descontos, status: it.status || null,
    }));
    const keys = [...new Set(itemRows.map((r) => r.order_key))];
    // Completa cliente_codigo a partir do cabeçalho quando não vier no item
    const bad = (c: string) => !/^\d+$/.test(String(c || "").trim());
    const missing = keys.filter((k) => itemRows.some((r) => r.order_key === k && bad(r.cliente_codigo)));
    for (let i = 0; i < missing.length; i += 300) {
      const { data } = await supabase.from("erp_orders").select("external_key, cliente_codigo")
        .eq("store_id", store.id).in("external_key", missing.slice(i, i + 300));
      const map = new Map((data || []).map((d) => [d.external_key, d.cliente_codigo]));
      for (const r of itemRows) if (bad(r.cliente_codigo)) r.cliente_codigo = map.get(r.order_key) || r.cliente_codigo || "";
    }
    for (let i = 0; i < keys.length; i += 300) {
      const { error } = await supabase.from("erp_order_items").delete()
        .eq("store_id", store.id).in("order_key", keys.slice(i, i + 300));
      if (error) return json({ error: `Falha ao limpar itens: ${error.message}` }, 500);
    }
    for (let i = 0; i < itemRows.length; i += 1000) {
      const chunk = itemRows.slice(i, i + 1000);
      const { error } = await supabase.from("erp_order_items").insert(chunk);
      if (error) return json({ error: `Falha ao gravar itens: ${error.message}`, orderItemsSaved }, 500);
      orderItemsSaved += chunk.length;
    }
  }

  // 6) Itens das notas fiscais (dw_nota_fiscal_item) — substitui os itens de cada nota recebida
  let invoiceItemsSaved = 0;
  const invoiceItemsMissing: string[] = [];
  if (body.invoice_items.length) {
    const seq = new Map<string, number>();
    const rows = body.invoice_items.map((it) => {
      const ik = invoiceKeyOf(it.filial_codigo, it.nota_fiscal_numero, it.nota_fiscal_serie);
      const base = `${ik}|${it.produto_codigo}`;
      const n = (seq.get(base) || 0) + 1; seq.set(base, n);
      return {
        store_id: store.id, invoice_key: ik, external_key: `${base}|${n}`,
        cliente_codigo: "", vendedor_codigo: "", data_emissao: null as string | null,
        produto_codigo: it.produto_codigo, quantidade: it.quantidade_total_faturamento,
        valor_unitario: it.valor_unitario_faturamento, valor_total: it.valor_total_faturamento,
        comissao_valor: it.comissao_valor, cfop: it.cfop || null,
      };
    });
    const keys = [...new Set(rows.map((r) => r.invoice_key))];
    const head = new Map<string, { cliente_codigo: string; vendedor_codigo: string; data_emissao: string | null }>();
    for (let i = 0; i < keys.length; i += 300) {
      const { data, error } = await supabase.from("customer_invoices").select("external_key, cliente_codigo, vendedor_codigo, data_emissao")
        .eq("store_id", store.id).in("external_key", keys.slice(i, i + 300));
      if (error) return json({ error: `Falha ao ler notas: ${error.message}` }, 500);
      for (const d of data || []) head.set(d.external_key, d);
    }
    const valid = rows.filter((r) => {
      const h = head.get(r.invoice_key);
      if (!h) return false;
      r.cliente_codigo = h.cliente_codigo; r.vendedor_codigo = h.vendedor_codigo; r.data_emissao = h.data_emissao;
      return true;
    });
    invoiceItemsMissing.push(...keys.filter((k) => !head.has(k)));
    const okKeys = keys.filter((k) => head.has(k));
    for (let i = 0; i < okKeys.length; i += 300) {
      const { error } = await supabase.from("customer_invoice_items").delete()
        .eq("store_id", store.id).in("invoice_key", okKeys.slice(i, i + 300));
      if (error) return json({ error: `Falha ao limpar itens de NF: ${error.message}` }, 500);
    }
    for (let i = 0; i < valid.length; i += 1000) {
      const chunk = valid.slice(i, i + 1000);
      const { error } = await supabase.from("customer_invoice_items").insert(chunk);
      if (error) return json({ error: `Falha ao gravar itens de NF: ${error.message}`, invoiceItemsSaved }, 500);
      invoiceItemsSaved += chunk.length;
    }
  }

  return json({ ok: true, titlesUpserted, invoicesUpserted, invoicesCancelled, ordersCancelledByNf, boletosSaved, ordersUpserted, orderItemsSaved, invoiceItemsSaved, invoiceItemsMissing: invoiceItemsMissing.slice(0, 100), boletoErrors: boletoErrors.slice(0, 50) });
});
