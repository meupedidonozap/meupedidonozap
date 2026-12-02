import { useState } from 'react';
import { hiddenFromCustomer } from '@/lib/erpCancelledOrder';
import { useParams, Link, useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, ShoppingBag, Loader2, Pencil, AlertCircle, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { useStoreBySlug } from '@/hooks/useStores';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerOrders, useCustomerErpOrders, useCustomerProfile } from '@/hooks/useCustomerProfile';
import { useCart } from '@/contexts/CartContext';
import { supabase } from '@/integrations/supabase/client';
import { setEditingQuote } from '@/lib/quoteEditing';
import { loadItemsForEdit } from '@/lib/editRecalc';
import { resolveStorePriceTable } from '@/lib/pricing';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import DicoloreMenu from '@/components/DicoloreMenu';
import StoreAccessFeedback from '@/components/StoreAccessFeedback';
import { useSellerMode } from '@/hooks/useSellerMode';

const statusLabels: Record<string, { label: string; color: string }> = {
  orcamento: { label: 'Devolvido p/ ajuste', color: 'bg-amber-100 text-amber-800' },
  pendente: { label: 'Pendente', color: 'bg-yellow-100 text-yellow-700' },
  liberado: { label: 'Liberado', color: 'bg-blue-100 text-blue-700' },
  confirmado: { label: 'Confirmado', color: 'bg-blue-100 text-blue-700' },
  preparando: { label: 'Preparando', color: 'bg-orange-100 text-orange-700' },
  enviado: { label: 'Enviado', color: 'bg-purple-100 text-purple-700' },
  entregue: { label: 'Entregue', color: 'bg-green-100 text-green-700' },
  cancelado: { label: 'Cancelado', color: 'bg-red-100 text-red-700' },
};

const ERP_STATUS: Record<string, { label: string; color: string }> = {
  N: { label: 'Sem OF e sem NF', color: 'bg-red-100 text-red-700' },
  S: { label: 'Com OF e sem NF', color: 'bg-blue-100 text-blue-700' },
  F: { label: 'Com OF e com NF', color: 'bg-green-100 text-green-700' },
  C: { label: 'Cancelado', color: 'bg-muted text-muted-foreground' },
};
const noZeros = (v: any) => String(v ?? '').trim().replace(/^0+/, '');

export default function OrderHistoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: store, isLoading: storeLoading } = useStoreBySlug(slug || '');
  const { user, loading: authLoading } = useAuth();
  const access = useSellerMode(store?.slug === 'dicolore' ? store.id : undefined);
  const { data: profile } = useCustomerProfile(user?.id, store?.id);
  const code = profile?.customerCode || '';
  const { data: localOrders = [], isLoading: ordersLoading } = useCustomerOrders(user?.id, store?.id, code);
  const { data: erpOrders = [] } = useCustomerErpOrders(store?.id, code);
  const { setStoreId, clearCart, addItem } = useCart();
  const [editingId, setEditingId] = useState<string | null>(null);

  const erpKeys = new Set(erpOrders.flatMap((e: any) => [noZeros(e.codigo), noZeros(e.codigo_importacao)]));
  const orders = [
    ...localOrders
      .filter((o: any) => !hiddenFromCustomer(o))
      .filter((o: any) => !erpKeys.has(noZeros(o.order_number)) && !(o.erp_order_code && erpKeys.has(noZeros(o.erp_order_code))))
      .map((o: any) => ({ ...o, _date: o.created_at })),
    ...erpOrders.map((e: any) => ({ ...e, _erp: true, _date: e.data_emissao })),
  ].sort((a: any, b: any) => String(b._date || '').localeCompare(String(a._date || '')));

  const editOrder = async (id: string) => {
    if (!store) return;
    setEditingId(id);
    try {
      const { data: order, error } = await supabase.from('orders').select('id, customer, items, status, xml_downloaded_at').eq('id', id).single();
      if (error) throw error;
      if (order.status !== 'orcamento') throw new Error('Este pedido não está mais disponível para edição');
      if (order.xml_downloaded_at) throw new Error('Pedido já transmitido: não pode ser editado');
      setStoreId(store.id);
      clearCart();
      const recalc = await loadItemsForEdit(store.id, (order.items as any[]) || [], resolveStorePriceTable(store.slug, (profile as any)?.priceTable ?? (order.customer as any)?.priceTable));
      for (const it of recalc.items) addItem(it);
      setEditingQuote({ id: order.id, storeId: store.id, customerName: (order.customer as any)?.name || 'Meu pedido', byCustomer: true });
      const oldTable = (order.customer as any)?.priceTable;
      const newTable = (profile as any)?.priceTable;
      if (oldTable && newTable && String(oldTable) !== String(newTable)) {
        toast.warning(`Sua tabela de preços mudou da Tabela ${oldTable} para a Tabela ${newTable}. Os preços e as faixas de desconto foram recalculados.`, { duration: 10000 });
      } else {
        toast.success('Pedido carregado no carrinho para edição');
      }
      navigate(`/${store.slug}`);
    } catch (e: any) {
      toast.error(e.message || 'Erro ao abrir pedido');
    } finally {
      setEditingId(null);
    }
  };

  if (storeLoading || authLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (store?.slug === 'dicolore' && (access.loading || access.accessError)) return <StoreAccessFeedback error={access.accessError} retry={access.retryAccess} />;
  if (store?.slug === 'dicolore' && access.isStaff) return <Navigate to="/dicolore/vendedor/vendas" replace />;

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

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Faça login para ver seus pedidos</h1>
          <Button asChild className="mt-4"><Link to={`/${store.slug}`}>Voltar à loja</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="container flex h-14 items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link to={`/${store.slug}`}><ArrowLeft className="h-5 w-5" /></Link>
          </Button>
          {store.slug === 'dicolore' && <DicoloreMenu store={store} />}
          <h1 className="font-bold">Meus Pedidos</h1>
        </div>
      </header>

      <main className="container py-6">
        {ordersLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
        ) : orders.length === 0 ? (
          <div className="py-16 text-center">
            <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground/30" />
            <h3 className="mt-4 text-lg font-semibold">Nenhum pedido encontrado</h3>
            <p className="text-muted-foreground">Você ainda não fez nenhum pedido nesta loja</p>
            <Button asChild className="mt-4"><Link to={`/${store.slug}`}>Ir às compras</Link></Button>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order: any) => {
              if (order._erp) {
                const st = ERP_STATUS[order.status] || { label: order.status, color: 'bg-muted text-muted-foreground' };
                return (
                  <Card key={`erp-${order.id}`}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold">Pedido #{noZeros(order.codigo_importacao || order.codigo)}</p>
                          <p className="text-sm text-muted-foreground">{order.data_emissao ? order.data_emissao.split('-').reverse().join('/') : ''}</p>
                          {order.ordem_faturamento && <p className="text-sm">OF: {order.ordem_faturamento}</p>}
                          {order.nota_fiscal_numero && <p className="text-sm font-semibold text-primary">NF: {order.nota_fiscal_numero}</p>}
                        </div>
                        <Badge className={st.color}>{st.label}</Badge>
                      </div>
                      <div className="mt-3 flex justify-between border-t pt-2 font-bold">
                        <span>Total</span>
                        <span>{formatCurrency(Number(order.valor_total || 0))}</span>
                      </div>
                    </CardContent>
                  </Card>
                );
              }
              const status = statusLabels[order.status] || { label: order.status, color: 'bg-muted text-muted-foreground' };
              const items = (order.items as any[]) || [];
              const editable = order.status === 'orcamento' && !order.xml_downloaded_at;
              return (
                <Card key={order.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-bold">Pedido #{order.order_number}</p>
                        <p className="text-sm text-muted-foreground">{formatDateTime(order.created_at)}</p>
                        {order.erp_order_code && <p className="text-sm font-semibold text-primary">Pedido ERP: {order.erp_order_code}</p>}
                      </div>
                      <Badge className={status.color}>{status.label}</Badge>
                    </div>
                    {editable && (
                      <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>A empresa devolveu este pedido para ajuste. Edite os itens e finalize novamente.</span>
                      </div>
                    )}
                    <div className="mt-3 space-y-1 text-sm">
                      {items.map((item: any, i: number) => (
                        <div key={i} className="flex justify-between gap-2">
                          <div className="text-muted-foreground min-w-0">
                            <div>{item.quantity}x {item.name}</div>
                            {(item.size || item.color) && (
                              <div className="text-xs opacity-70 mt-0.5">
                                {item.size && <span>Tam: {item.size}</span>}
                                {item.size && item.color && <span className="mx-1">•</span>}
                                {item.color && <span>Cor: {item.color}</span>}
                              </div>
                            )}
                          </div>
                          <span className="shrink-0">{formatCurrency(item.price * item.quantity)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex justify-between border-t pt-2 font-bold">
                      <span>Total</span>
                      <span>{formatCurrency(Number(order.total))}</span>
                    </div>
                    <Button
                      variant="outline"
                      className="mt-3 w-full"
                      onClick={() => {
                        import('@/lib/shareOrderPdf')
                          .then(m => m.shareOrderPdf(order.id, store.name, store.slug === 'dicolore' ? 'preview' : 'auto'))
                          .catch((e: any) => toast.error(e?.message || 'Não foi possível gerar o PDF'));
                      }}
                    >
                      <FileDown className="mr-2 h-4 w-4" />
                      {store.slug === 'dicolore' ? 'Ver / Enviar PDF' : 'Baixar / Enviar PDF'}
                    </Button>
                    {store.slug === 'dicolore' && <Button variant="outline" className="mt-2 w-full" onClick={() => {
                      import('@/lib/shareOrderPdf').then(m => m.shareOrderPdf(order.id, store.name, 'download'))
                        .catch((e: unknown) => toast.error(e instanceof Error ? e.message : 'Não foi possível baixar o PDF.'));
                    }}><FileDown className="mr-2 h-4 w-4" />Baixar PDF</Button>}
                    {['pending', 'failed'].includes(order.payment_status) && order.status !== 'cancelado' && (
                      <Button className="mt-2 w-full" onClick={() => navigate(`/${store.slug}/pagar/${order.id}`)}>
                        Pagar agora (PIX / Cartão)
                      </Button>
                    )}
                    {editable && (
                      <Button className="mt-2 w-full" disabled={editingId === order.id} onClick={() => editOrder(order.id)}>
                        {editingId === order.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Pencil className="mr-2 h-4 w-4" />}
                        Editar pedido
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
