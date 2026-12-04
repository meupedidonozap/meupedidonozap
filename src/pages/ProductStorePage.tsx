import { computeGroupDiscounts } from '@/lib/groupDiscounts';
import { customerDiscountsBlocked } from '@/lib/customerDiscountPolicy';
import { reportOrderPriceIssues } from '@/lib/orderPriceIssues';
import CustomerPushShortcut from '@/components/CustomerPushShortcut';
import { addPendingStockLog, removalReason, stockLogEntries, stockLogNote } from '@/lib/stockLog';
import { ThemeToggle } from '@/components/ThemeToggle';
import { effectiveMinOrder } from '@/lib/minOrder';
import { useState, useMemo, useEffect } from 'react';

import { Helmet } from 'react-helmet-async';
import { useParams, Link } from 'react-router-dom';
import {
  Menu, Search, ShoppingCart, Grid, List, Plus, Minus, X,
  MapPin, Phone, Clock, Trash2, ArrowRight, Tag, Loader2,
  User, LogOut, LayoutDashboard, ShoppingBag, LogIn, FolderOpen,
  Receipt, FileText,
} from 'lucide-react';
import { useStoreBySlug } from '@/hooks/useStores';
import { useCategories } from '@/hooks/useCategories';
import { useProducts } from '@/hooks/useProducts';
import { useDicoloreRefresh } from '@/hooks/useDicoloreRefresh';
import { STOCK_DATA } from '@/lib/dicoloreRefresh';
import { supabase } from '@/integrations/supabase/client';
import type { Product } from '@/types';
import { useCart } from '@/contexts/CartContext';
import ClosedBanner from '@/components/ClosedBanner';
import QuantityStepper from '@/components/QuantityStepper';
import { getWaiterSession } from '@/components/WaiterModeFAB';
import { formatCurrency } from '@/lib/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetFooter,
} from '@/components/ui/sheet';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { useStoreAdmin } from '@/hooks/useStoreAdmin';
import { useAuth } from '@/hooks/useAuth';
import { NotifyMeDialog } from '@/components/NotifyMeDialog';
import { useActiveCustomerProfile } from '@/hooks/useActiveCustomerProfile';
import SellerModeBar from '@/components/SellerModeBar';
import EditingQuoteBanner from '@/components/EditingQuoteBanner';
import FinancialAlertBanner from '@/components/FinancialAlertBanner';
import { useEditingQuote } from '@/lib/quoteEditing';
import DicoloreMenu from '@/components/DicoloreMenu';
import StoreAccessFeedback from '@/components/StoreAccessFeedback';
import { useTechnicalMaterials, materialLabel } from '@/hooks/useTechnicalMaterials';
import PendingOrdersCard from '@/components/PendingOrdersCard';
import { isManagedCustomerStore } from '@/lib/customerDataAccess';
import CustomerAuthDialog from '@/components/CustomerAuthDialog';
import VariantDialog from '@/components/VariantDialog';
import ProductDetailDialog from '@/components/ProductDetailDialog';
import OpenQuoteAlert from '@/components/OpenQuoteAlert';
import { wouldExceedMaterialApoio, MATERIAL_APOIO_MSG } from '@/lib/materialApoio';
import {
  resolveProductPrice,
  resolveVariantPrice,
  getProductPriceOrNull,
  getVariantPriceOrNull,
  hasStock,
  normalizePriceTable,
  storeDefaultPriceTable,
  resolveStorePriceTable,
  type PriceTable,
} from '@/lib/pricing';

const UNDEFINED_CATEGORY_ID = '__indefinido__';

export default function ProductStorePage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: store, isLoading: storeLoading } = useStoreBySlug(slug || '');
  const editingQuote = useEditingQuote(store?.id);
  const { data: categories = [] } = useCategories(store?.id);
  const { data: allProducts = [] } = useProducts(store?.id);
  const { data: techMaterials = [] } = useTechnicalMaterials(store?.slug === 'dicolore' ? store?.id : undefined);
  const productsWithMaterial = useMemo(() => new Set(techMaterials.filter(m => m.isActive).flatMap(m => m.productIds)), [techMaterials]);
  const { cart, itemDiscounts, discountRules, setStoreId, addItem, removeItem, updateQuantity, clearCart, applyCoupon, removeCoupon, setDiscountRules, setCustomerPriceTable, setDiscountsBlocked, revalidatePrices } = useCart();
  const { user, signOut } = useAuth();
  const [notifyProduct, setNotifyProduct] = useState<any>(null);
  const { hasAccess: hasAdminAccess } = useStoreAdmin(store?.id);
  const {
    profile: customerProfile,
    profileLoading,
    isSellerMode,
    selectedCustomer,
    selectCustomer,
    seller,
  } = useActiveCustomerProfile(store?.id, store?.slug);
  useDicoloreRefresh(store?.id, STOCK_DATA, selectedCustomer?.id || 'catalog-entry');
  const isJewos = store?.slug === 'jewosnewborn';
  const stockEnabled = (store?.settings as any)?.useStockIntegration === true || isJewos;
  // Jewos: todos veem o saldo. Demais lojas: só Vendedor/Televendas.
  const showStockQty = isJewos || (stockEnabled && isSellerMode);
  const stockQty = (p: Product) =>
    p.hasVariants
      ? (p.variants ?? []).reduce((s, v) => s + Math.max(0, Number(v.stock ?? 0)), 0)
      : Math.max(0, Number(p.stock ?? 0));

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const allowList = (store?.settings as any)?.catalogViewModes?.list !== false;
  const allowGrid = (store?.settings as any)?.catalogViewModes?.grid !== false;
  const bothModes = allowList && allowGrid;
  useEffect(() => {
    if (!allowList && viewMode === 'list') setViewMode('grid');
    else if (!allowGrid && viewMode === 'grid') setViewMode('list');
  }, [allowList, allowGrid, viewMode]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<{ color?: string; size?: string } | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<any>(null);

  useEffect(() => {
    if (store) {
      setStoreId(store.id);
      setDiscountRules(store.settings.discountRules || []);
    }
  }, [store, setStoreId, setDiscountRules]);

  // Sync the customer's price table into the cart (default 4 for visitors/unknown).
  const activePriceTable: PriceTable = resolveStorePriceTable(store?.slug, customerProfile?.priceTable);
  const noDiscount = customerDiscountsBlocked(store?.slug, customerProfile);
  useEffect(() => {
    if (store?.slug === 'dicolore' && (profileLoading || seller.accessError)) return;
    setDiscountsBlocked(noDiscount);
  }, [noDiscount, setDiscountsBlocked, store?.slug, profileLoading, seller.accessError]);

  // Promoções com Qtd. mínima 0: mostra o preço promocional já no catálogo, sem estar no carrinho
  const previewPct = (product: Product): number => {
    if (noDiscount) return 0;
    if (product.hasVariants) return 0;
    const inCartPct = itemDiscounts[`${product.id}-`];
    if (inCartPct) return inCartPct;
    const category = categories.find(c => c.id === product.categoryId);
    const virtual = [{ productId: product.id, name: product.name, price: 0, quantity: 0, groupId: product.groupId || category?.name || undefined, categoryId: product.categoryId || undefined } as any];
    return computeGroupDiscounts(virtual, discountRules, activePriceTable).itemDiscounts[`${product.id}-`] || 0;
  };
  useEffect(() => {
    if (store?.slug === 'dicolore' && (profileLoading || seller.accessError)) return;
    setCustomerPriceTable(activePriceTable);
  }, [activePriceTable, setCustomerPriceTable, store?.slug, profileLoading, seller.accessError]);

  // Somente produtos com preço válido (> 0) na tabela do cliente.
  // Produtos com variação mantêm apenas as variações com preço válido.
  const purchasableProducts = useMemo(() => {
    const result: Product[] = [];
    for (const product of allProducts) {
      if (!product.isActive) continue;
      if (product.hasVariants && product.variants && product.variants.length > 0) {
        const variants = product.variants.filter(
          v => getVariantPriceOrNull(v, activePriceTable) !== null && (!stockEnabled || Number(v.stock ?? 0) > 0),
        );
        if (variants.length === 0) continue;
        result.push(variants.length === product.variants.length ? product : { ...product, variants });
      } else {
        if (getProductPriceOrNull(product, activePriceTable) === null) continue;
        result.push(product);
      }
    }
    return result;
  }, [allProducts, activePriceTable]);

  // Mapa id->nome de categoria (permite consolidar categorias duplicadas por nome)
  const categoryNameById = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach(c => m.set(c.id, c.name));
    m.set(UNDEFINED_CATEGORY_ID, 'Indefinido');
    return m;
  }, [categories]);

  // Produto sem categoria (ou categoria removida) entra em "Indefinido".
  const productCategoryKey = (p: Product) =>
    ((categoryNameById.get(p.categoryId) || '').trim().toLowerCase()) || 'indefinido';

  // Categorias que realmente possuem produtos disponíveis para este cliente
  const categoryNamesWithProducts = useMemo(() => {
    const s = new Set<string>();
    purchasableProducts.forEach(p => s.add(productCategoryKey(p)));
    return s;
  }, [purchasableProducts, categoryNameById]);

  // Lista de categorias única por nome (evita duplicatas no menu)
  const uniqueCategories = useMemo(() => {
    const seen = new Set<string>();
    const list = categories.filter(c => {
      const key = (c.name || '').trim().toLowerCase();
      if (!key || seen.has(key) || !categoryNamesWithProducts.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (categoryNamesWithProducts.has('indefinido') && !seen.has('indefinido')) {
      list.push({ id: UNDEFINED_CATEGORY_ID, name: 'Indefinido' } as any);
    }
    return list;
  }, [categories, categoryNamesWithProducts]);

  const selectedCategoryName = useMemo(() => {
    if (selectedCategory === 'all') return null;
    return (categoryNameById.get(selectedCategory) || '').trim().toLowerCase();
  }, [selectedCategory, categoryNameById]);

  const filteredProducts = useMemo(() => {
    return purchasableProducts.filter(product => {
      const matchesSearch =
        product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.description.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = !selectedCategoryName || productCategoryKey(product) === selectedCategoryName;
      return matchesSearch && matchesCategory;
    });
  }, [purchasableProducts, searchTerm, selectedCategoryName, categoryNameById]);

  const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  // Remove do carrinho itens que deixaram de ter preço na tabela atual do cliente
  useEffect(() => {
    if (store?.slug === 'dicolore' && (profileLoading || seller.accessError)) return;
    if (!allProducts.length || !cart.items.length) return;
    const invalid = cart.items.filter(item => {
      const product = purchasableProducts.find(p => p.id === item.productId);
      if (!product) return true;
      if (item.variantId) return !product.variants?.some(v => v.id === item.variantId);
      return false;
    });
    if (invalid.length === 0) {
      // Reprecifica itens salvos no navegador com a tabela atual do cliente
      revalidatePrices(allProducts as any, stockEnabled);
      return;
    }
    invalid.forEach(item => removeItem(item.productId, item.variantId));
    const reasonOf = (item: any) => removalReason(item, allProducts as any, activePriceTable, stockEnabled);
    if (store?.slug === 'dicolore' && cart.storeId) addPendingStockLog(cart.storeId, stockLogEntries(invalid, reasonOf, 'Carrinho'));
    if (!reportOrderPriceIssues({ items: invalid.map(i => ({ ...i, reason: reasonOf(i) })), table: activePriceTable, removal: true, title: 'Itens removidos do carrinho', description: `Estes itens não estão mais disponíveis para venda e foram removidos do carrinho.${store?.slug === 'dicolore' && cart.storeId ? stockLogNote(cart.storeId) : ''}` }, store?.slug)) toast.warning('Alguns itens não estão disponíveis para a sua tabela de preço e foram removidos.');
  }, [purchasableProducts, allProducts, cart.items, removeItem, revalidatePrices, store?.slug, profileLoading, seller.accessError]);

  const handleAddToCart = (product: Product, variant?: { color?: string; size?: string }) => {
    const variantData = variant && product.hasVariants
      ? product.variants?.find(v => v.color === variant.color && v.size === variant.size)
      : null;
    // Resolve groupId: usa group_id do produto, senão usa o nome da categoria
    const category = categories.find(c => c.id === product.categoryId);
    const resolvedGroupId = product.groupId || category?.name || undefined;
    const unitPrice = variantData
      ? getVariantPriceOrNull(variantData, activePriceTable)
      : getProductPriceOrNull(product, activePriceTable);
    if (unitPrice === null) {
      toast.error(`${store?.slug === 'dicolore' ? `${product.name} (Código: ${product.code || 'Não informado'}): ` : ''}Este item não está disponível para a sua tabela de preço.`);
      return;
    }
    if (!hasStock(product, variantData, stockEnabled)) {
      toast.error('Produto sem estoque no momento.');
      return;
    }
    const check = wouldExceedMaterialApoio(
      cart.items,
      product.id,
      unitPrice,
      allProducts,
      store?.settings.materialApoio,
    );
    if (check.exceeds) {
      toast.error(MATERIAL_APOIO_MSG);
      return;
    }
    addItem({
      productId: product.id,
      variantId: variantData?.id,
      groupId: resolvedGroupId,
      categoryId: product.categoryId || undefined,
      name: product.name,
      code: product.code,
      color: variant?.color,
      size: variant?.size,
      price: unitPrice,
      quantity: 1,
      image: product.image,
    });
    toast.success('Produto adicionado ao carrinho!');
    setSelectedProduct(null);
    setSelectedVariant(null);
  };

  const handleProductClick = (product: Product) => {
    if (product.hasVariants && product.variants && product.variants.length > 0) {
      setSelectedProduct(product);
      setSelectedVariant({});
    } else {
      handleAddToCart(product);
    }
  };

  const handleApplyCoupon = async () => {
    if (!store?.id || !couponInput.trim()) return;
    const { data, error } = await supabase.rpc('validate_coupon', {
      _store_id: store.id,
      _code: couponInput.trim(),
      _subtotal: cart.subtotal,
    });
    if (error) { toast.error('Erro ao validar cupom'); return; }
    const result = data as any;
    if (!result?.valid) {
      if (result?.reason === 'expired') toast.error('Cupom expirado');
      else if (result?.reason === 'exhausted') toast.error('Cupom esgotado');
      else if (result?.reason === 'min_order') toast.error(`Pedido mínimo de ${formatCurrency(Number(result.minOrderValue) || 0)} para este cupom`);
      else toast.error('Cupom inválido');
      return;
    }
    applyCoupon(result.code, Number(result.discount) || 0);
    toast.success('Cupom aplicado!');
    setCouponInput('');
  };

  const uniqueColors = selectedProduct?.variants
    ? [...new Set(selectedProduct.variants.map(v => v.color).filter(Boolean))]
    : [];
  const uniqueSizes = selectedProduct?.variants
    ? [...new Set(selectedProduct.variants.map(v => v.size).filter(Boolean))]
    : [];
  const availableSizes = selectedVariant?.color && selectedProduct?.variants
    ? selectedProduct.variants.filter(v => v.color === selectedVariant.color).map(v => v.size).filter(Boolean)
    : uniqueSizes;

  if (store?.slug === 'dicolore' && (profileLoading || seller.accessError)) {
    return <StoreAccessFeedback error={seller.accessError} retry={seller.retryAccess} />;
  }

  if (storeLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!store) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Loja não encontrada</h1>
          <Button asChild className="mt-4"><Link to="/">Voltar</Link></Button>
        </div>
      </div>
    );
  }

  const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname.endsWith('.lovable.app');
  const isMabelleCustomDomain = store.slug === 'mabelle' && !isLocalHost;
  // Usa o domínio atualmente acessado para que o atalho do iPhone
  // ("Adicionar à Tela de Início") fixe exatamente esta loja.
  const canonicalBase = isLocalHost ? 'https://meupedidonozap.online' : window.location.origin;
  const canonicalUrl = isMabelleCustomDomain ? canonicalBase : `${canonicalBase}/${store.slug}`;
  const platformSuffix = store.slug === 'mabelle' ? '' : ' | MeuPedidoNoZap';

    const jsonLdProducts = filteredProducts.slice(0, 50).map(product => ({
      "@type": "Product",
      name: product.name,
      description: product.description || product.name,
      sku: product.code,
      image: product.image || undefined,
      offers: {
        "@type": "Offer",
        price: product.basePrice.toFixed(2),
        priceCurrency: "BRL",
        availability: "https://schema.org/InStock",
        url: canonicalUrl,
      },
    }));

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: store.name,
      url: canonicalUrl,
      numberOfItems: jsonLdProducts.length,
      itemListElement: jsonLdProducts.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: p,
      })),
    };

    return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{store.name}{platformSuffix}</title>
        <meta name="description" content={`Faça seu pedido em ${store.name}. ${store.address || 'Peça online via WhatsApp.'}`} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={store.name} />
        <meta property="og:description" content={`Peça online via WhatsApp em ${store.name}`} />
        <meta property="og:image" content={store.logo || store.banner || 'https://meupedidonozap.lovable.app/placeholder.svg'} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="website" />
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-card shadow-sm">
        <div className={store.slug === 'dicolore' ? "container flex flex-col gap-2 py-2 overflow-x-hidden lg:h-16 lg:flex-row lg:items-center lg:gap-4 lg:py-0" : "container flex h-16 items-center justify-between gap-4"}>
          <div className={store.slug === 'dicolore' ? "flex flex-shrink-0 flex-row flex-wrap items-center gap-1.5" : "contents"}>
          {store.slug === 'dicolore' && <DicoloreMenu store={store} />}
          <Sheet open={isCategoryOpen} onOpenChange={setIsCategoryOpen}>
            <SheetTrigger asChild>
              {store.slug === 'dicolore' ? (
                <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-full px-3" aria-label="Categorias"><FolderOpen className="h-4 w-4" /> Categorias</Button>
              ) : (
                <Button variant="ghost" size="icon" aria-label="Categorias"><Menu className="h-5 w-5" /></Button>
              )}
            </SheetTrigger>
            <SheetContent side="left" className="w-80 flex flex-col h-full">
              <SheetHeader><SheetTitle>Categorias</SheetTitle></SheetHeader>
              <ScrollArea className="flex-1 mt-6 -mr-4 pr-4">
                <div className="space-y-1">
                  <button onClick={() => { setSelectedCategory('all'); setIsCategoryOpen(false); }}
                    className={`w-full rounded-lg px-4 py-3 text-left transition-colors ${selectedCategory === 'all' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                    Todos os Produtos
                  </button>
                  {uniqueCategories.map(category => (
                    <button key={category.id} onClick={() => { setSelectedCategory(category.id); setIsCategoryOpen(false); }}
                      className={`w-full rounded-lg px-4 py-3 text-left transition-colors ${selectedCategory === category.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                      {category.name}
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </SheetContent>
          </Sheet>
          <ThemeToggle />
          {store.slug === 'dicolore' && user && customerProfile && !seller.isStaff && !isSellerMode && <CustomerPushShortcut storeId={store.id} userId={user.id} />}
          {store.slug === 'dicolore' && techMaterials.some(m => m.isActive) && (
            <Button variant="outline" size="sm" asChild className="h-9 rounded-full px-3">
              <Link to={`/${store.slug}/material-tecnico`}>{materialLabel(store.settings)}</Link>
            </Button>
          )}
          </div>
          <div className={store.slug === 'dicolore' ? "flex w-full min-w-0 items-center justify-between gap-2" : "contents"}>
          <Link to={`/${store.slug}`} className="min-w-0 flex items-center gap-2">
            {store.logo && (
              <img src={store.logo} alt={store.name} className="h-10 w-10 flex-shrink-0 rounded-full object-cover" />
            )}
            <h1 className="text-lg font-bold truncate">{store.name}</h1>
          </Link>
          <div className="flex flex-shrink-0 items-center gap-1">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1">
                    <User className="h-5 w-5" />
                    <span className="text-sm max-w-[100px] truncate">
                      {(store.slug === 'dicolore' && seller.isStaff ? seller.sellerName?.split(' ')[0] : customerProfile?.name?.split(' ')[0]) || seller.sellerName?.split(' ')[0] || user.email?.split('@')[0] || 'Perfil'}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem className="text-xs text-muted-foreground" disabled>{user.email}</DropdownMenuItem>
                  {!isManagedCustomerStore(store.slug) && <DropdownMenuItem asChild><Link to={`/${store.slug}/meus-dados`} className="gap-2"><User className="h-4 w-4" /> Meus dados</Link></DropdownMenuItem>}
                  {!(store.slug === 'dicolore' && seller.isStaff) && <DropdownMenuItem asChild>
                    <Link to={`/${store.slug}/pedidos`} className="gap-2"><ShoppingBag className="h-4 w-4" /> Meus Pedidos</Link>
                  </DropdownMenuItem>}
                  {store.slug === 'dicolore' && !seller.isStaff && (
                    <>
                      <DropdownMenuItem asChild>
                        <Link to={`/${store.slug}/notas-fiscais`} className="gap-2"><FileText className="h-4 w-4" /> Minhas Notas Fiscais</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to={`/${store.slug}/titulos`} className="gap-2"><Receipt className="h-4 w-4" /> Meus Títulos / Boletos</Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  {hasAdminAccess && (
                    <DropdownMenuItem asChild>
                      <Link to={`/${store.slug}/admin`} className="gap-2"><LayoutDashboard className="h-4 w-4" /> Painel Admin</Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => signOut()} className="gap-2 text-destructive"><LogOut className="h-4 w-4" /> Sair</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button variant="ghost" size="sm" className="gap-1" onClick={() => setAuthDialogOpen(true)}>
                <LogIn className="h-4 w-4" />
                <span className="text-sm">Faça Login</span>
              </Button>
            )}
          <Sheet open={isCartOpen} onOpenChange={setIsCartOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="relative">
                <ShoppingCart className="h-5 w-5" />
                {totalItems > 0 && (
                  <Badge className="absolute -right-1 -top-1 h-5 w-5 rounded-full p-0 text-xs">{totalItems}</Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent className="flex w-full flex-col sm:max-w-md">
              <SheetHeader className="flex-row items-center justify-between space-y-0">
                <SheetTitle className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5" /> Carrinho <Badge variant="secondary">{totalItems} itens</Badge>
                </SheetTitle>
                {cart.items.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={clearCart} className="text-destructive hover:text-destructive">
                    <Trash2 className="mr-1 h-4 w-4" /> Limpar
                  </Button>
                )}
              </SheetHeader>
              <div className="flex-1 overflow-auto py-4">
                {cart.items.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
                    <ShoppingCart className="h-12 w-12 opacity-50" />
                    <p className="mt-4">Seu carrinho está vazio</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {cart.items.map(item => {
                      const itemKey = `${item.productId}-${item.variantId || ''}`;
                      const discPct = itemDiscounts[itemKey] || 0;
                      const discountedPrice = discPct > 0 ? item.price * (1 - discPct / 100) : item.price;
                      return (
                        <Card key={`${item.productId}-${item.variantId || 'default'}`}>
                          <CardContent className="p-4">
                            <div className="flex gap-3">
                              {item.image && <img src={item.image} alt={item.name} className="h-16 w-16 rounded object-cover" />}
                              <div className="flex-1">
                                <div className="flex items-start justify-between">
                                  <div>
                                    <p className="font-medium">{item.name}</p>
                                    {(item.color || item.size) && <p className="text-sm text-muted-foreground">{item.color} {item.size}</p>}
                                    <Badge variant="outline" className="mt-1 font-mono text-xs">{item.code}</Badge>
                                  </div>
                                  <button onClick={() => removeItem(item.productId, item.variantId)} className="text-muted-foreground hover:text-destructive">
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                                <div className="mt-2 flex items-center justify-between">
                                  <div>
                                    {discPct > 0 ? (
                                      <div>
                                        <span className="text-xs text-muted-foreground line-through">{formatCurrency(item.price)}</span>
                                        <Badge className="ml-1 text-xs bg-accent text-accent-foreground">-{discPct}%</Badge>
                                        <p className="font-semibold text-accent">{formatCurrency(discountedPrice)} un.</p>
                                      </div>
                                    ) : (
                                      <p className="font-semibold">{formatCurrency(item.price)} un.</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateQuantity(item.productId, item.quantity - 1, item.variantId)}>
                                      <Minus className="h-3 w-3" />
                                    </Button>
                                    <span className="w-8 text-center font-medium">{item.quantity}</span>
                                    <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => {
                                      const check = wouldExceedMaterialApoio(cart.items, item.productId, item.price, allProducts, store?.settings.materialApoio);
                                      if (check.exceeds) { toast.error(MATERIAL_APOIO_MSG); return; }
                                      updateQuantity(item.productId, item.quantity + 1, item.variantId);
                                    }}>
                                      <Plus className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                                <p className="mt-1 text-sm text-muted-foreground">
                                  {item.quantity} x {formatCurrency(discountedPrice)} = {formatCurrency(discountedPrice * item.quantity)}
                                </p>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
              {cart.items.length > 0 && (
                <div className="border-t pt-4">
                  <div className="mb-4">
                    {cart.couponCode ? (
                      <div className="flex items-center justify-between rounded-lg bg-accent/10 p-3">
                        <div className="flex items-center gap-2"><Tag className="h-4 w-4 text-accent" /><span className="font-medium">{cart.couponCode}</span></div>
                        <Button variant="ghost" size="sm" onClick={removeCoupon}><X className="h-4 w-4" /></Button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Input placeholder="Cupom de desconto" value={couponInput} onChange={e => setCouponInput(e.target.value.toUpperCase())} />
                        <Button variant="outline" onClick={handleApplyCoupon}>Aplicar</Button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(cart.subtotal)}</span></div>
                    {cart.quantityDiscount > 0 && <div className="flex justify-between text-accent"><span>Desc. quantidade</span><span>-{formatCurrency(cart.quantityDiscount)}</span></div>}
                    {cart.couponDiscount > 0 && <div className="flex justify-between text-accent"><span>Cupom ({cart.couponCode})</span><span>-{formatCurrency(cart.couponDiscount)}</span></div>}
                    <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total</span><span>{formatCurrency(cart.total)}</span></div>
                  </div>
                  {(() => {
                    const minOrder = effectiveMinOrder(store, !!isSellerMode);
                    const effectiveTotal = cart.subtotal - (cart.quantityDiscount || 0);
                    const missing = Math.max(0, minOrder - effectiveTotal);
                    if (minOrder > 0 && missing > 0) {
                      return (
                        <div className="mt-3 rounded-md border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900 dark:border-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-200">
                          <p className="font-semibold">Pedido mínimo: {formatCurrency(minOrder)}</p>
                          <p>Faltam <strong>{formatCurrency(missing)}</strong> em produtos para finalizar (já considerando descontos).</p>
                        </div>
                      );
                    }
                    return null;
                  })()}
                  <SheetFooter className="mt-4 flex-col gap-2 sm:flex-col">
                    <Button onClick={() => setIsCartOpen(false)} variant="outline" className="w-full">Continuar Comprando</Button>
                    {isSellerMode && store.slug === 'dicolore' && (
                      selectedCustomer ? (
                        <Button asChild variant="outline" className="w-full border-accent text-accent">
                          <Link to={`/${store.slug}/checkout?salvarOrcamento=1`}>Salvar Orçamento</Link>
                        </Button>
                      ) : (
                        <Button variant="outline" className="w-full border-accent text-accent" onClick={() => { setIsCartOpen(false); toast.info('Selecione o cliente no topo da página para salvar o orçamento.'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Salvar Orçamento</Button>
                      )
                    )}
                    {(() => {
                      const minOrder = effectiveMinOrder(store, !!isSellerMode);
                      const effectiveTotal = cart.subtotal - (cart.quantityDiscount || 0);
                      const belowMin = minOrder > 0 && effectiveTotal < minOrder;
                      return belowMin ? (
                        <Button disabled className="w-full gap-2 bg-accent text-accent-foreground hover:bg-accent/90">
                          Finalizar Pedido <ArrowRight className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button asChild className="w-full gap-2 bg-accent text-accent-foreground hover:bg-accent/90">
                          <Link to={`/${store.slug}/checkout`}>Finalizar Pedido <ArrowRight className="h-4 w-4" /></Link>
                        </Button>
                      );
                    })()}
                  </SheetFooter>
                </div>
              )}
            </SheetContent>
          </Sheet>
          </div>
          </div>
        </div>

        <div className="container pb-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Buscar produto ou código..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10" />
            </div>
            {bothModes && (
              <>
                <Button
                  variant="outline"
                  aria-label="Visualizar em lista"
                  onClick={() => setViewMode('list')}
                  className={`shrink-0 gap-1.5 px-2.5 text-xs font-semibold ${viewMode === 'list' ? 'bg-primary text-primary-foreground' : ''}`}
                >
                  <List className="h-4 w-4" />
                  LISTA
                </Button>
                <Button
                  variant="outline"
                  aria-label="Visualizar em quadros"
                  onClick={() => setViewMode('grid')}
                  className={`shrink-0 gap-1.5 px-2.5 text-xs font-semibold ${viewMode === 'grid' ? 'bg-primary text-primary-foreground' : ''}`}
                >
                  <Grid className="h-4 w-4" />
                  QUADRO
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="container pb-4">
          <div className="flex items-center justify-between">
            <Badge variant="outline" className="cursor-pointer" onClick={() => setIsCategoryOpen(true)}>
              {selectedCategory === 'all' ? 'Todos os Produtos' : (categoryNameById.get(selectedCategory) || '')}
            </Badge>
            <span className="text-sm text-muted-foreground">{filteredProducts.length} produtos</span>
          </div>
        </div>
      </header>

      <ClosedBanner store={store} />
      <div className="container mt-3">
        <PendingOrdersCard storeId={store?.id} />
      </div>
      {store && <NotifyMeDialog open={!!notifyProduct} onOpenChange={(o) => !o && setNotifyProduct(null)} storeId={store.id} product={notifyProduct} userId={user?.id} email={user?.email} profile={customerProfile as any} />}
      <FinancialAlertBanner storeId={store?.id} slug={store?.slug} customerCode={(customerProfile as any)?.customerCode ?? (customerProfile as any)?.customer_code} customerName={customerProfile?.name} isSellerMode={isSellerMode && !!selectedCustomer} company={(store?.settings as any)?.titlesCompany} />
      {editingQuote && <EditingQuoteBanner name={editingQuote.customerName} onCancel={() => clearCart()} />}
      {isSellerMode && store?.slug === 'dicolore' && (
        <OpenQuoteAlert storeId={store.id} storeSlug={store.slug} customer={selectedCustomer as any} seller={seller as any} disabled={!!editingQuote} />
      )}
      {isSellerMode && store && (
        <SellerModeBar
          storeId={store.id}
          storeSlug={store.slug}
          sellerCodes={seller.isAdmin ? [] : seller.sellerCodes}
          selectedCustomer={selectedCustomer}
          onSelect={selectCustomer}
          onChangeCustomer={() => { if (!editingQuote) clearCart(); }}
          salesForce={{
            enabled: store.slug === 'dicolore' && !seller.isManager,
            askOnSelect: seller.isSeller && !seller.isTelevendas,
            unvisitedPeriodDays: Number((store.settings as any)?.unvisitedPeriodDays) || 30,
            visitReasons: ((store.settings as any)?.visitReasons as string[]) || [],
            maxCheckinDistanceMeters: Number((store.settings as any)?.maxCheckinDistanceMeters) || 300,
          }}
        />
      )}


      <main className="container py-4">
        {viewMode === 'list' ? (
          <div className="space-y-3">
            {filteredProducts.map(product => (
              <Card key={product.id} className="transition-shadow hover:shadow-md">
                <CardContent className="flex items-center gap-4 p-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white">
                    {product.image ? <img src={product.image} alt={product.name} loading="lazy" onClick={() => setDetailProduct(product)} className="h-full w-full cursor-pointer object-contain" /> : <div className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground">Sem foto</div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Badge variant="outline" className="mb-1 font-mono text-xs">{product.code}</Badge>
                    <h3 className="font-medium line-clamp-3">{product.name}</h3>
                    {productsWithMaterial.has(product.id) && (
                    <Link to={`/${store.slug}/material-tecnico?produto=${product.id}`} className="mt-1 inline-block text-xs font-semibold text-primary underline">Saiba mais</Link>
                  )}
                    {(() => {
                      const base = resolveProductPrice(product, activePriceTable);
                      const pct = previewPct(product);
                      if (pct > 0) {
                        return (
                          <div>
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-muted-foreground line-through">{formatCurrency(base)}</span>
                              <Badge className="text-[10px] bg-accent text-accent-foreground">-{Number(pct.toFixed(2))}%</Badge>
                            </div>
                            <p className="text-lg font-bold text-accent">{formatCurrency(base * (1 - pct / 100))} un.</p>
                          </div>
                        );
                      }
                      return <p className="text-lg font-bold text-primary">{formatCurrency(base)}</p>;
                    })()}
                    {!hasStock(product, null, stockEnabled) && !product.hasVariants && (
                      <div className="mt-1 flex items-center gap-2">
                        <Badge variant="destructive" className="text-[10px]">ESGOTADO</Badge>
                        <button type="button" className="text-xs font-semibold text-primary underline" onClick={(e) => { e.stopPropagation(); setNotifyProduct(product); }}>Avise-me</button>
                      </div>
                    )}
                    {showStockQty && hasStock(product, null, stockEnabled) && (
                      <Badge variant="outline" className="mt-1 border-primary/40 bg-primary/10 text-[10px] text-primary">Estoque: {stockQty(product)} un.</Badge>
                    )}
                  </div>
                  {(product.hasVariants || hasStock(product, null, stockEnabled)) && (
                    <Button size="icon" className="shrink-0 bg-primary hover:bg-primary/90" onClick={(e) => { e.stopPropagation(); handleProductClick(product); }}><Plus className="h-5 w-5" /></Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map(product => (
              <Card key={product.id} className="overflow-hidden transition-shadow hover:shadow-md">
                <div className="aspect-square overflow-hidden bg-white">
                  {product.image ? <img src={product.image} alt={product.name} loading="lazy" onClick={() => setDetailProduct(product)} className="h-full w-full cursor-pointer object-contain p-1" /> : <div className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground">Sem foto</div>}
                </div>
                <CardContent className="p-3">
                  <Badge variant="outline" className="mb-1 font-mono text-xs">{product.code}</Badge>
                  <h3 className="text-sm font-medium line-clamp-3">{product.name}</h3>
                  {productsWithMaterial.has(product.id) && (
                    <Link to={`/${store.slug}/material-tecnico?produto=${product.id}`} className="mt-1 inline-block text-xs font-semibold text-primary underline">Saiba mais</Link>
                  )}
                  {!hasStock(product, null, stockEnabled) && !product.hasVariants && (
                    <div className="mt-1 flex items-center gap-2">
                      <Badge variant="destructive" className="text-[10px]">ESGOTADO</Badge>
                      <button type="button" className="text-xs font-semibold text-primary underline" onClick={(e) => { e.stopPropagation(); setNotifyProduct(product); }}>Avise-me</button>
                    </div>
                  )}
                  {showStockQty && hasStock(product, null, stockEnabled) && (
                    <Badge variant="outline" className="mt-1 border-primary/40 bg-primary/10 text-[10px] text-primary">Estoque: {stockQty(product)} un.</Badge>
                  )}
                  {(() => {
                    const cartQty = product.hasVariants
                      ? 0
                      : cart.items.filter(i => i.productId === product.id && !i.variantId).reduce((s, i) => s + i.quantity, 0);
                    return (
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        {(() => {
                          const base = resolveProductPrice(product, activePriceTable);
                          const pct = previewPct(product);
                          if (pct > 0) {
                            return (
                              <div>
                                <div className="flex items-center gap-1">
                                  <span className="text-xs text-muted-foreground line-through">{formatCurrency(base)}</span>
                                  <Badge className="text-[10px] bg-accent text-accent-foreground">-{Number(pct.toFixed(2))}%</Badge>
                                </div>
                                <p className="font-bold text-accent">{formatCurrency(base * (1 - pct / 100))} un.</p>
                              </div>
                            );
                          }
                          return <p className="font-bold text-primary">{formatCurrency(base)}</p>;
                        })()}
                        {(() => {
                          const variantQty = product.hasVariants
                            ? cart.items.filter(i => i.productId === product.id).reduce((s, i) => s + i.quantity, 0)
                            : cartQty;
                          const buyable = product.hasVariants || hasStock(product, null, stockEnabled);
                          return (
                            <QuantityStepper
                              value={variantQty}
                              className="w-full justify-between sm:w-auto sm:justify-start"
                              inputReadOnly={product.hasVariants || !buyable}
                              decrementDisabled={product.hasVariants || cartQty === 0}
                              incrementDisabled={!buyable}
                              onChange={(n) => {
                                if (product.hasVariants || !buyable) return;
                                const unit = cart.items.find(i => i.productId === product.id && !i.variantId)?.price
                                  ?? getProductPriceOrNull(product, activePriceTable) ?? 0;
                                const delta = n - cartQty;
                                if (delta > 0) {
                                  const check = wouldExceedMaterialApoio(cart.items, product.id, unit * delta, allProducts, store?.settings.materialApoio);
                                  if (check.exceeds) { toast.error(MATERIAL_APOIO_MSG); return; }
                                }
                                if (cartQty === 0 && n > 0) {
                                  handleAddToCart(product);
                                  if (n > 1) updateQuantity(product.id, n);
                                } else {
                                  updateQuantity(product.id, n);
                                }
                              }}
                              onIncrement={() => {
                                if (product.hasVariants || cartQty === 0) { handleProductClick(product); return; }
                                const unit = cart.items.find(i => i.productId === product.id && !i.variantId)?.price ?? 0;
                                const check = wouldExceedMaterialApoio(cart.items, product.id, unit, allProducts, store?.settings.materialApoio);
                                if (check.exceeds) { toast.error(MATERIAL_APOIO_MSG); return; }
                                updateQuantity(product.id, cartQty + 1);
                              }}
                              onDecrement={() => updateQuantity(product.id, cartQty - 1)}
                            />
                          );
                        })()}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {filteredProducts.length === 0 && (
          <div className="py-16 text-center">
            <Search className="mx-auto h-12 w-12 text-muted-foreground/30" />
            <h3 className="mt-4 text-lg font-semibold">Nenhum produto encontrado</h3>
            <p className="text-muted-foreground">Tente buscar por outro termo</p>
          </div>
        )}
      </main>

      <ProductDetailDialog
        product={detailProduct}
        onOpenChange={(o) => { if (!o) setDetailProduct(null); }}
        canBuy={!!detailProduct && (detailProduct.hasVariants || hasStock(detailProduct, null, stockEnabled))}
        onAdd={(p) => handleProductClick(p as any)}
        priceLabel={detailProduct ? (() => { const base = resolveProductPrice(detailProduct, activePriceTable); const pct = previewPct(detailProduct); return pct > 0 ? <p className="text-xl font-bold text-accent">{formatCurrency(base * (1 - pct / 100))} <span className="text-sm text-muted-foreground line-through">{formatCurrency(base)}</span></p> : <p className="text-xl font-bold text-primary">{formatCurrency(base)}</p>; })() : null}
      />
      {/* Variant Selection Dialog */}
      <VariantDialog
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        uniqueColors={uniqueColors as string[]}
        uniqueSizes={uniqueSizes as string[]}
        availableSizes={availableSizes as string[]}
        selectedVariant={selectedVariant}
        setSelectedVariant={setSelectedVariant}
        onAddToCart={handleAddToCart}
        priceTable={activePriceTable}
        stockEnabled={stockEnabled || store.slug === 'jewosnewborn'}
      />

      <footer className="border-t bg-card py-6">
        <div className="container">
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <div className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" /><p>{store.address}</p></div>
            <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted-foreground" />{(() => { const raw = String(store.whatsapp || store.phone || '').replace(/\D/g, ''); if (!raw) return <p>{store.phone}</p>; const num = raw.startsWith('55') && raw.length > 11 ? raw : `55${raw}`; return <a href={`https://wa.me/${num}?text=${encodeURIComponent(`Olá, vim pelo catálogo da loja ${store.name}.`)}`} target="_blank" rel="noopener noreferrer" className="text-primary underline">{store.phone || store.whatsapp}</a>; })()}</div>
            <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-muted-foreground" /><p>Seg-Sex: 08:00-18:00</p></div>
          </div>
        </div>
      </footer>
      {totalItems > 0 && !isCartOpen && !getWaiterSession() && (
        <div className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card p-3 shadow-lg">
          <Button onClick={() => setIsCartOpen(true)} className="w-full gap-2 bg-accent text-accent-foreground hover:bg-accent/90">
            <ShoppingCart className="h-5 w-5" /> Ver Carrinho ({totalItems} {totalItems === 1 ? 'item' : 'itens'}) — {formatCurrency(cart.total)}
          </Button>
        </div>
      )}
      <CustomerAuthDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} storeId={store?.id || ''} storeSlug={store?.slug} allowSignup={store?.settings?.allowCustomerSignup !== false} requireApproval={(store?.settings as any)?.requireLoginToBrowse === true} />
    </div>
  );
}
