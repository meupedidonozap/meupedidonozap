import { getProductPriceOrNull, getVariantPriceOrNull, hasStock, type PriceTable } from '@/lib/pricing';
import { getEditingQuote } from '@/lib/quoteEditing';
import type { CartItem, Product } from '@/types';

/** Ocorrência do "Log do pedido": item que o sistema removeu ou diminuiu ao recalcular um pedido salvo em edição. */
export type StockLogEntry = {
  at: string;
  by?: string;
  action: 'removido' | 'reduzido';
  code: string;
  name: string;
  requested: number;
  kept: number;
  reason: string;
  where: string;
};

export const REASON_STOCK = 'Sem estoque';
export const REASON_PRICE = 'Sem preço na tabela do cliente';
export const REASON_INACTIVE = 'Produto inativo ou fora do catálogo';
const MAX_ENTRIES = 200;
const PENDING_TTL_MS = 12 * 60 * 60 * 1000;

type LoggedItem = Pick<CartItem, 'productId' | 'variantId' | 'name' | 'code' | 'quantity'> & Partial<Pick<CartItem, 'color' | 'size'>>;

/** Por que um item do carrinho deixou de poder ser vendido, conferido contra o catálogo atual. */
export function removalReason(item: LoggedItem, products: Product[], table: PriceTable, stockEnabled: boolean): string {
  const product = products.find(p => p.id === item.productId);
  if (!product || !product.isActive) return REASON_INACTIVE;
  const variant = item.variantId ? (product.variants || []).find(v => v.id === item.variantId) : undefined;
  if (item.variantId && !variant) return REASON_INACTIVE;
  const price = variant ? getVariantPriceOrNull(variant, table) : getProductPriceOrNull(product, table);
  if (price == null) return REASON_PRICE;
  if (!hasStock(product, variant, stockEnabled)) return REASON_STOCK;
  return REASON_INACTIVE;
}

/** Monta as ocorrências. `kept` menor que a quantidade pedida e maior que zero vira "reduzido". */
export function stockLogEntries(
  items: (LoggedItem & { kept?: number })[],
  reason: string | ((item: LoggedItem) => string),
  where: string,
  at = new Date().toISOString(),
): StockLogEntry[] {
  return (items || []).map(it => {
    const requested = Number(it.quantity) || 0;
    const kept = Math.max(0, Math.min(requested, Number(it.kept) || 0));
    const variant = [it.size, it.color].filter(Boolean).join(' / ');
    return {
      at, action: kept > 0 ? 'reduzido' as const : 'removido' as const,
      code: String(it.code || '').trim(),
      name: `${String(it.name || '').trim()}${variant ? ` (${variant})` : ''}`,
      requested, kept,
      reason: typeof reason === 'function' ? reason(it) : reason,
      where,
    };
  });
}

const sameEntry = (a: StockLogEntry, b: StockLogEntry) =>
  a.code === b.code && a.name === b.name && a.action === b.action && a.requested === b.requested && a.kept === b.kept && a.reason === b.reason;

/** Junta o log já gravado no pedido com as ocorrências novas, sem repetir e identificando o usuário. */
export function mergeStockLog(existing: unknown, pending: StockLogEntry[], by?: string): StockLogEntry[] {
  const out: StockLogEntry[] = Array.isArray(existing) ? (existing as StockLogEntry[]).filter(e => e && typeof e === 'object') : [];
  for (const entry of pending || []) {
    if (out.some(e => sameEntry(e, entry) && e.at === entry.at)) continue;
    out.push({ ...entry, by: entry.by || by || undefined });
  }
  return out.slice(-MAX_ENTRIES);
}

/* Ocorrências do carrinho ainda não gravado: ficam no aparelho até o pedido ser salvo. */
const key = (storeId: string) => `stock_log_${storeId}`;
export const isDicolorePath = () => typeof window !== 'undefined' && window.location.pathname.split('/')[1] === 'dicolore';

export function readPendingStockLog(storeId: string, now = Date.now()): StockLogEntry[] {
  if (!storeId) return [];
  try {
    const list = JSON.parse(localStorage.getItem(key(storeId)) || '[]');
    if (!Array.isArray(list)) return [];
    return list.filter((e: any) => e && now - new Date(e.at).getTime() < PENDING_TTL_MS);
  } catch { return []; }
}

/** O log só vale para pedido já salvo que está sendo editado; carrinho novo e clonagem não registram. */
export const isEditingSavedOrder = (storeId: string) => !!storeId && !!getEditingQuote(storeId);
export const stockLogNote = (storeId: string) => (isEditingSavedOrder(storeId) ? ' A lista fica guardada no Log do pedido.' : '');

export function addPendingStockLog(storeId: string, entries: StockLogEntry[]) {
  if (!storeId || !entries?.length || !isEditingSavedOrder(storeId)) return;
  const list = readPendingStockLog(storeId);
  for (const entry of entries) if (!list.some(e => sameEntry(e, entry))) list.push(entry);
  try { localStorage.setItem(key(storeId), JSON.stringify(list.slice(-MAX_ENTRIES))); } catch { /* armazenamento indisponível */ }
}

export function clearPendingStockLog(storeId: string) {
  if (!storeId) return;
  try { localStorage.removeItem(key(storeId)); } catch { /* armazenamento indisponível */ }
}

/** Linha do log: quantidade que estava no pedido salvo x quantidade que ficou após o recálculo do sistema. */
export type ItemChange = { code: string; name: string; orig: number; sent: number };

/** Normaliza o confronto gravado no pedido e descarta o que não mudou. */
export function itemChanges(diff: unknown): ItemChange[] {
  if (!Array.isArray(diff)) return [];
  return diff
    .filter(r => r && typeof r === 'object')
    .map((r: any) => ({ code: String(r.code || '').trim(), name: String(r.name || '').trim(), orig: Number(r.orig) || 0, sent: Number(r.sent) || 0 }))
    .filter(r => (r.code || r.name) && r.sent < r.orig);
}

export const piecesLabel = (n: number) => `${Number(n).toLocaleString('pt-BR')} ${Number(n) === 1 ? 'peça' : 'peças'}`;
