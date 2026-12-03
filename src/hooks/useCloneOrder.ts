import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useCart } from '@/contexts/CartContext';
import { useSellerContext } from '@/contexts/SellerContext';
import { mapProfile } from '@/hooks/useCustomerProfile';
import { mapProduct } from '@/hooks/useProducts';
import { buildCloneItems, type CloneLine } from '@/lib/orderClone';
import { resolveStorePriceTable } from '@/lib/pricing';
import { setEditingQuote } from '@/lib/quoteEditing';
import { addPendingStockLog, stockLogEntries, REASON_STOCK } from '@/lib/stockLog';

export type CloneStore = { id: string; slug: string };
export type CloneSource = {
  customerCode?: string | null;
  cpfCnpj?: string | null;
  /** Itens de um pedido do MPZ */
  orderItems?: any[];
  /** Pedido do ERP e seus itens sincronizados */
  erpOrder?: any;
  erpItems?: any[];
};

const trim = (v: unknown) => String(v ?? '').trim();
const mpzLines = (items: any[]): CloneLine[] => (items || []).filter(i => i?.productId)
  .map(i => ({ productId: i.productId, code: i.code, quantity: Number(i.quantity), source: i }));

async function loadProducts(storeId: string, column: 'id' | 'code', values: string[]) {
  const out: any[] = [];
  const unique = [...new Set(values.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 150) {
    const { data, error } = await supabase.from('products').select('*, product_variants(*)')
      .eq('store_id', storeId).in(column, unique.slice(i, i + 150));
    if (error) throw error;
    out.push(...(data || []));
  }
  return out.map(mapProduct);
}

/** Pedido do MPZ que deu origem a um pedido do ERP (mesmo cliente), lido sob a permissão do usuário. */
export async function findMpzOrderForErp(storeId: string, erp: any): Promise<any | null> {
  const found: any[] = [];
  const ref = trim(erp?.codigo);
  if (/^\d{1,9}$/.test(ref)) {
    const { data } = await supabase.from('orders').select('*').eq('store_id', storeId).eq('order_number', Number(ref)).limit(5);
    found.push(...(data || []));
  }
  const erpCode = trim(erp?.codigo_importacao);
  if (erpCode) {
    const { data } = await supabase.from('orders').select('*').eq('store_id', storeId).eq('erp_order_code', erpCode).limit(5);
    found.push(...(data || []));
  }
  return found.find(o => trim((o.customer as any)?.customerCode) === trim(erp?.cliente_codigo)) || null;
}

/** Pedido do ERP sem itens sincronizados: usa o pedido original do MPZ, se for do mesmo cliente. */
async function mpzItemsForErpOrder(storeId: string, erp: any): Promise<any[]> {
  return (((await findMpzOrderForErp(storeId, erp))?.items as any[]) || []);
}

/** Copia um pedido existente para o carrinho como um pedido NOVO do mesmo cliente. */
export function useCloneOrder(store?: CloneStore | null) {
  const navigate = useNavigate();
  const { selectCustomer } = useSellerContext();
  const { cart, setStoreId, clearCart, addItem } = useCart();
  const [busy, setBusy] = useState(false);

  const clone = useCallback(async (src: CloneSource, onDone?: () => void) => {
    if (!store) return;
    setBusy(true);
    try {
      const code = trim(src.customerCode);
      let profile: any = null;
      if (code) {
        const { data, error } = await supabase.from('customer_profiles').select('*').eq('store_id', store.id).eq('customer_code', code).limit(1);
        if (error) throw error;
        profile = data?.[0];
      }
      if (!profile && src.cpfCnpj) {
        const { data, error } = await supabase.from('customer_profiles').select('*').eq('store_id', store.id).eq('cpf_cnpj', src.cpfCnpj).limit(1);
        if (error) throw error;
        profile = data?.[0];
      }
      if (!profile) throw new Error('Cliente do pedido não encontrado na sua carteira. Não é possível clonar.');
      const table = resolveStorePriceTable(store.slug, profile.price_table);

      let lines: CloneLine[];
      let products: any[];
      if (src.erpItems?.length) {
        lines = src.erpItems.map(i => ({ code: trim(i.produto_codigo), quantity: Number(i.quantidade) }));
        products = await loadProducts(store.id, 'code', lines.map(l => l.code!));
      } else {
        const items = src.orderItems?.length ? src.orderItems : src.erpOrder ? await mpzItemsForErpOrder(store.id, src.erpOrder) : [];
        lines = mpzLines(items);
        products = await loadProducts(store.id, 'id', lines.map(l => l.productId!));
      }
      if (!lines.length) throw new Error('Os itens deste pedido ainda não foram sincronizados. Tente novamente mais tarde.');

      // Saldo lido agora: os produtos acima acabaram de vir do banco.
      const { data: storeRow, error: storeError } = await supabase.from('stores').select('settings').eq('id', store.id).single();
      if (storeError) throw storeError;
      const stockEnabled = (storeRow?.settings as any)?.useStockIntegration === true;
      const { items, skipped, outOfStock, dropped } = buildCloneItems(lines, products, table, stockEnabled);
      if (!items.length) throw new Error(outOfStock.length && !skipped.length
        ? 'Todos os itens deste pedido estão sem estoque hoje.'
        : 'Nenhum item deste pedido está disponível hoje para este cliente.');
      if (cart.storeId === store.id && cart.items.length > 0
        && !window.confirm('O carrinho atual será substituído pelos itens do pedido clonado. Continuar?')) return;

      selectCustomer({ ...mapProfile(profile), customerCode: profile.customer_code || undefined });
      setStoreId(store.id);
      clearCart();
      // Pedido novo: nunca salvar por cima de um pedido que estava em edição.
      setEditingQuote(null);
      for (const it of items) addItem(it);
      // Depois de esvaziar o carrinho: o que ficou de fora acompanha o pedido novo como "Log do pedido".
      if (store.slug === 'dicolore') {
        addPendingStockLog(store.id, stockLogEntries(dropped as any,
          (d: any) => d.reason === 'stock' ? REASON_STOCK : 'Inativo ou sem preço na tabela do cliente', 'Clonagem'));
      }
      toast.success(`Pedido clonado: ${items.length} ${items.length === 1 ? 'item' : 'itens'} no carrinho de ${profile.name}`);
      if (skipped.length) {
        const shown = skipped.slice(0, 8).join(', ');
        toast.warning(`${skipped.length} ${skipped.length === 1 ? 'item ficou' : 'itens ficaram'} de fora (inativo ou sem preço na tabela do cliente): ${shown}${skipped.length > 8 ? '…' : ''}`, { duration: 10000 });
      }
      if (outOfStock.length) {
        const shown = outOfStock.slice(0, 8).join(', ');
        toast.warning(`${outOfStock.length} ${outOfStock.length === 1 ? 'item ficou' : 'itens ficaram'} de fora por falta de estoque: ${shown}${outOfStock.length > 8 ? '…' : ''}`, { duration: 10000 });
      }
      onDone?.();
      navigate(`/${store.slug}`);
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível clonar o pedido');
    } finally {
      setBusy(false);
    }
  }, [store, cart.storeId, cart.items.length, selectCustomer, setStoreId, clearCart, addItem, navigate]);

  return { clone, busy };
}
