import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const VAPID_PUBLIC = "BJ6oIN09KH0dVoehG1bB8w1ebT4B6vWQ2AeAEpdfv8sEWkhu3vhTOMHebadvnRujYhAF7pWKgZSZOtyaozsU3jk";

// Envia push "produto disponível" para quem pediu Avise-me, quando o produto tem estoque.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    const body = await req.json().catch(() => ({}));
    const productId = String(body?.product_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(productId)) return json({ error: "product_id inválido" }, 400);

    const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY");
    if (!VAPID_PRIVATE) throw new Error("VAPID_PRIVATE_KEY not configured");
    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:contato@meupedidonozap.com.br", VAPID_PUBLIC, VAPID_PRIVATE);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: product } = await sb.from("products").select("id, name, stock, is_active, store_id").eq("id", productId).maybeSingle();
    if (!product || !product.is_active || Number(product.stock) <= 0) return json({ ok: true, sent: 0, reason: "sem estoque" });
    const { data: store } = await sb.from("stores").select("slug").eq("id", product.store_id).maybeSingle();

    // Reenvio manual de um pedido específico (sino do painel): exige equipe da loja; o envio automático só pega os ainda não avisados.
    const wishId = body?.wish_id == null ? "" : String(body.wish_id);
    if (wishId && !/^[0-9a-f-]{36}$/i.test(wishId)) return json({ error: "wish_id inválido" }, 400);
    if (wishId) {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: auth } = await sb.auth.getUser(token);
      const uid = auth?.user?.id;
      const { data: allowed } = uid ? await sb.rpc("has_any_store_access", { _user_id: uid, _store_id: product.store_id }) : { data: false };
      if (!allowed) return json({ error: "Não autorizado" }, 403);
      // Vendedor/televendas só reenvia para cliente da própria carteira (mesma regra da leitura da lista).
      const { data: wish } = await sb.from("product_wishlist").select("store_id, customer_profile_id, user_id, whatsapp, email")
        .eq("id", wishId).eq("product_id", productId).maybeSingle();
      const { data: inScope } = wish ? await sb.rpc("wishlist_in_scope", {
        _user_id: uid, _store_id: wish.store_id, _profile_id: wish.customer_profile_id, _wish_user_id: wish.user_id,
        _whatsapp: wish.whatsapp, _email: wish.email,
      }) : { data: false };
      if (!inScope) return json({ error: "Não autorizado" }, 403);
    }
    let wq = sb.from("product_wishlist").select("id, user_id, customer_profile_id").eq("product_id", productId);
    wq = wishId ? wq.eq("id", wishId) : wq.is("push_notified_at", null);
    const { data: wishes } = await wq;
    if (!wishes?.length) return json({ ok: true, sent: 0 });

    const profileIds = wishes.map((w: any) => w.customer_profile_id).filter(Boolean);
    const userIds = wishes.map((w: any) => w.user_id).filter(Boolean);
    let subs: any[] = [];
    if (profileIds.length || userIds.length) {
      const ors = [
        profileIds.length ? `customer_profile_id.in.(${profileIds.join(",")})` : "",
        userIds.length ? `user_id.in.(${userIds.join(",")})` : "",
      ].filter(Boolean).join(",");
      const { data } = await sb.from("push_subscriptions").select("id, endpoint, p256dh, auth, user_id, customer_profile_id")
        .eq("kind", "customer").eq("is_active", true).eq("store_id", product.store_id).or(ors);
      subs = data || [];
    }

    const payload = JSON.stringify({
      title: "Produto disponível!",
      body: `Olá, o produto "${product.name}" que você queria já está disponível para compra.`,
      url: `/${store?.slug || ""}`,
      tag: `wish-${productId}`,
    });
    let sent = 0; const dead: string[] = []; const notified: string[] = [];
    for (const w of wishes) {
      const mine = subs.filter((s) => (w.customer_profile_id && s.customer_profile_id === w.customer_profile_id) || (w.user_id && s.user_id === w.user_id));
      let delivered = 0;
      for (const s of mine) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload); sent++; delivered++; }
        catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.id); }
      }
      // Só conta como avisado quem recebeu em pelo menos um aparelho; os demais seguem pendentes.
      if (delivered > 0) notified.push(w.id);
    }
    if (notified.length) await sb.from("product_wishlist").update({ push_notified_at: new Date().toISOString() }).in("id", notified);
    if (dead.length) await sb.from("push_subscriptions").update({ is_active: false }).in("id", dead);
    return json({ ok: true, sent, requests: wishes.length, notified: notified.length });
  } catch (err) {
    console.error("notify-wishlist error", err);
    return json({ error: String(err) }, 500);
  }
});
