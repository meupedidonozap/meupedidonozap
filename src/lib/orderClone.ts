import { getProductPriceOrNull, getVariantPriceOrNull, hasStock, type PriceTable } from '@/lib/pricing';
import type { CartItem, Product } from '@/types';

/** Linha de um pedido existente (ERP ou MPZ) que será copiada para um pedido novo. */
export interface CloneLine {
  productId?: string;
  code?: string;
  quantity: number;
  /** Item original do MPZ, quando existe: preserva variação, observação e dados de kit. */
  source?: Partial<CartItem>;
}

const norm = (v: unknown) => String(v ?? '').trim().toUpperCase();

/**
 * Monta os itens do carrinho de um pedido clonado.
 * O clone é um pedido NOVO: usa o preço atual da tabela do cliente e deixa os descontos
 * para as regras vigentes. Produto inexistente, inativo ou sem preço na tabela fica de fora
 * e volta em `skipped` para o vendedor ser avisado. Com controle de estoque ligado na loja,
 * produto sem saldo hoje também fica de fora e volta em `outOfStock`.
 */
export function buildCloneItems(lines: CloneLine[], products: Product[], table: PriceTable, stockEnabled = false) {
  const items: CartItem[] = [];
  const skipped: string[] = [];
  const outOfStock: string[] = [];
  /** Mesmos itens de fora, com a quantidade pedida e o motivo, para o Log do pedido. */
  const dropped: { code: string; name: string; quantity: number; reason: 'unavailable' | 'stock' }[] = [];
  const drop = (line: CloneLine, label: string, quantity: number, reason: 'unavailable' | 'stock', product?: Product | null) =>
    dropped.push({ code: String(product?.code || line.code || line.source?.code || '').trim(), name: String(line.source?.name || product?.name || label).trim(), quantity, reason });
  for (const line of lines || []) {
    const quantity = Number(line.quantity);
    const label = String(line.code || line.source?.code || line.source?.name || '').trim() || 'item sem código';
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    const product = (line.productId && products.find(p => p.id === line.productId))
      || (line.code && products.find(p => norm(p.code) === norm(line.code)))
      || null;
    if (!product || !product.isActive) { skipped.push(label); drop(line, label, quantity, 'unavailable', product); continue; }
    const variantId = line.source?.variantId;
    const variant = variantId ? (product.variants || []).find(v => v.id === variantId) : undefined;
    if ((variantId && !variant) || (!variantId && product.hasVariants)) { skipped.push(label); drop(line, label, quantity, 'unavailable', product); continue; }
    const price = variant ? getVariantPriceOrNull(variant, table) : getProductPriceOrNull(product, table);
    if (price == null) { skipped.push(label); drop(line, label, quantity, 'unavailable', product); continue; }
    if (!hasStock(product, variant, stockEnabled)) { outOfStock.push(label); drop(line, label, quantity, 'stock', product); continue; }
    items.push({
      ...(line.source || {}),
      productId: product.id,
      variantId,
      groupId: product.groupId ?? line.source?.groupId,
      categoryId: product.categoryId || line.source?.categoryId || undefined,
      name: line.source?.name || product.name,
      code: product.code,
      image: line.source?.image ?? product.image,
      price,
      quantity,
      discountPercent: undefined,
    });
  }
  return { items, skipped, outOfStock, dropped };
}
