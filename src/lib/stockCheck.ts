import { hasStock } from '@/lib/pricing';
import type { CartItem, Product } from '@/types';

/**
 * Itens do carrinho que ficaram sem saldo, conferidos contra o estoque lido agora.
 * Mesma regra do catálogo: sem controle de estoque na loja nada é barrado, e produto
 * que não veio na leitura não é tratado como "sem estoque".
 */
export function outOfStockCartItems(items: CartItem[], products: Product[], enabled: boolean): CartItem[] {
  if (!enabled) return [];
  return (items || []).filter(it => {
    const product = products.find(p => p.id === it.productId);
    if (!product) return false;
    const variant = it.variantId ? (product.variants || []).find(v => v.id === it.variantId) : null;
    if (it.variantId && !variant) return false;
    return !hasStock(product, variant, true);
  });
}
