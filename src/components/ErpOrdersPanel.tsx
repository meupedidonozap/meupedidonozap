import { useEffect, useMemo, useState } from 'react';
import { useDicoloreQuery as useQuery, useDicoloreRemoteTerm } from '@/hooks/useDicoloreQuery';
import { Copy, Eye, FileDown, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/lib/formatters';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAllStoreSellers } from '@/hooks/useStoreSellers';
import { sortErpOrders, sortOrdersByStatus } from '@/lib/erpOrderSort';
import { Button } from '@/components/ui/button';
import { findMpzOrderForErp, useCloneOrder, type CloneStore } from '@/hooks/useCloneOrder';
import { buildOrderPdfFile, deliverOrderPdfFile, type PdfDeliveryMode } from '@/lib/shareOrderPdf';
import StockLogLink from '@/components/StockLogLink';
import { cleanSearch as clean, matchesOrderSearch, parseOrderSearch } from '@/lib/orderSearch';
import { fetchOrderSearchCodes } from '@/lib/orderSearchCodes';
import { buildMpzNumberIndex, mpzNumberOfErpOrder } from '@/lib/erpOrderMpzNumber';

type Props = {
  storeId: string;
  /** Nome da loja no cabeçalho do PDF do pedido */
  storeName?: string;
  /** Pedidos criados aqui que ainda não voltaram do ERP */
  localOrders?: any[];
  onLocalClick?: (id: string) => void;
  /** Vendedor com carteira restrita: só mostra estes códigos no filtro */
  allowedSellerCodes?: string[];
  /** Quem pode vender recebe o botão Clonar nos detalhes do pedido */
  cloneStore?: CloneStore | null;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  N: { label: 'Sem OF e sem NF', cls: 'bg-red-500' },
  S: { label: 'Com OF e sem NF', cls: 'bg-blue-500' },
  F: { label: 'Com OF e com NF', cls: 'bg-emerald-500' },
  L: { label: 'Pendente (toque para editar/liberar)', cls: 'bg-gray-400' },
  C: { label: 'Cancelado/excluído no ERP', cls: 'bg-muted-foreground' },
};

const PERIODS: Record<string, string> = {
  todos: 'Todo o período', hoje: 'Hoje', '7dias': 'Últimos 7 dias', mes: 'Este mês',
  mes_anterior: 'Mês anterior', '30dias': 'Últimos 30 dias', '90dias': 'Últimos 90 dias', ano: 'Este ano',
};
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthStart = (offset: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return localDay(d); };
function periodStart(p: string): string | undefined {
  const d = new Date();
  if (p === 'hoje') return localDay(d);
  if (p === '7dias') { d.setDate(d.getDate() - 7); return localDay(d); }
  if (p === '30dias') { d.setDate(d.getDate() - 30); return localDay(d); }
  if (p === '90dias') { d.setDate(d.getDate() - 90); return localDay(d); }
  if (p === 'mes') return monthStart(0);
  if (p === 'mes_anterior') return monthStart(-1);
  if (p === 'ano') return `${d.getFullYear()}-01-01`;
  return undefined;
}

const fmtDate = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

export default function ErpOrdersPanel({ storeId, storeName, localOrders = [], onLocalClick, allowedSellerCodes, cloneStore }: Props) {
  const [search, setSearch] = useState('');
  const [searchTerm, setTerm] = useState('');
  const term = useDicoloreRemoteTerm(searchTerm);
  const [open, setOpen] = useState<any | null>(null);
  const [statusF, setStatusF] = useState('todos');
  const [period, setPeriod] = useState('todos');
  const [sellerF, setSellerF] = useState('todos');
  const { data: sellers = [] } = useAllStoreSellers(storeId);
  useEffect(() => { const t = setTimeout(() => setTerm(clean(search)), 400); return () => clearTimeout(t); }, [search]);

  const { data: orders = [], isLoading, error, refetch } = useQuery({
    queryKey: ['erp-orders', storeId, term],
    queryFn: async () => {
      // Nome (razão social, fantasia, cidade) ou parte do telefone: acha os clientes e traz os pedidos deles.
      const p = parseOrderSearch(term);
      const t = p.term;
      const found = await fetchOrderSearchCodes(storeId, p);
      const codes = found && !p.numeric ? found : null;
      if (codes && !codes.length) return [];
      const phoneCodes = p.numeric && found?.length ? `,cliente_codigo.in.(${found.map((c) => `"${c}"`).join(',')})` : '';
      const all: any[] = [];
      for (let from = 0; from < 5000; from += 1000) {
        let q = supabase.from('erp_orders').select('*').eq('store_id', storeId)
          .order('data_emissao', { ascending: false }).order('codigo_importacao', { ascending: false }).order('id').range(from, from + 999);
        if (codes) q = q.in('cliente_codigo', codes);
        else if (t) q = q.or(`codigo.ilike.%${t}%,codigo_importacao.eq.${t},cliente_codigo.eq.${t},nota_fiscal_numero.ilike.${t}%,ordem_faturamento.eq.${t}${phoneCodes}`);
        const { data, error } = await q;
        if (error) throw error;
        all.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return sortErpOrders(all);
    },
  });

  const clientCodes = useMemo(() => [...new Set([...orders.map((o: any) => o.cliente_codigo), ...localOrders.map((o) => o.customer?.customerCode)]
    .map((c) => String(c || '').trim()).filter(Boolean))].sort(), [orders, localOrders]);
  const { data: clients = {} } = useQuery({
    queryKey: ['erp-orders-clients', storeId, clientCodes.join(',')],
    enabled: clientCodes.length > 0,
    queryFn: async () => {
      const map: Record<string, any> = {};
      for (let i = 0; i < clientCodes.length; i += 300) {
        const { data } = await supabase.from('customer_profiles').select('customer_code, name, nome_fantasia, city, uf, whatsapp, telefone_geral_2')
          .eq('store_id', storeId).in('customer_code', clientCodes.slice(i, i + 300));
        (data || []).forEach((c) => { map[String(c.customer_code || '').trim()] = c; });
      }
      return map;
    },
  });

  const rows = useMemo(() => {
    const erpCodes = new Set(orders.flatMap((o: any) => [String(o.codigo), String(o.codigo_importacao)]));
    const pending = localOrders
      // Pedidos antigos (XML manual / entregue) sem código ERP já estão no ERP com outro número: não duplicar como "Pendente".
      .filter((o) => o.erp_order_code || (!o.xml_downloaded_at && !['entregue', 'enviado', 'preparando'].includes(o.status)))
      .filter((o) => !erpCodes.has(String(o.order_number)) && !(o.erp_order_code && erpCodes.has(String(o.erp_order_code))))
      .map((o) => ({
        id: o.id, _local: true, codigo: o._offline ? 'OFFLINE' : String(o.order_number ?? ''),
        cliente_codigo: o.customer?.customerCode || '', data_emissao: o.created_at,
        valor_total: Number(o.total || 0), status: o.erp_order_code ? 'N' : 'L', _erp: o.erp_order_code || '',
        _name: o.customer?.name, _city: [o.customer?.city, o.customer?.uf].filter(Boolean).join(' - '),
        _seller: String(o.customer?.sellerCode || '').trim(), _log: o.items_diff, _phone: o.customer?.whatsapp,
      }));
    return sortOrdersByStatus([...pending, ...orders]);
  }, [orders, localOrders]);

  // Log do pedido (itens removidos/diminuídos pelo sistema na edição) dos pedidos do MPZ que já voltaram do ERP.
  const logByCode = useMemo(() => {
    const map = new Map<string, unknown>();
    localOrders.forEach((o) => {
      if (!Array.isArray(o.items_diff) || !o.items_diff.length) return;
      if (o.order_number != null) map.set(`n:${o.order_number}|${String(o.customer?.customerCode || '').trim()}`, o.items_diff);
      if (o.erp_order_code) map.set(`e:${String(o.erp_order_code).trim()}`, o.items_diff);
    });
    return map;
  }, [localOrders]);
  const logOf = (o: any) => o._local ? o._log
    : logByCode.get(`e:${String(o.codigo_importacao || '').trim()}`) ?? logByCode.get(`n:${String(o.codigo || '').trim()}|${String(o.cliente_codigo || '').trim()}`);

  // Número do MPZ (o mesmo da mensagem de transmissão) dos pedidos que já voltaram do ERP.
  const mpzNumbers = useMemo(() => buildMpzNumberIndex(localOrders), [localOrders]);

  const sellerOptions = useMemo(() => {
    const allowed = allowedSellerCodes?.length ? new Set(allowedSellerCodes.map((c) => c.trim())) : null;
    const map = new Map<string, string>();
    sellers.forEach((s) => { const c = String(s.code || '').trim(); if (c && (!allowed || allowed.has(c)) && !map.has(c)) map.set(c, s.name); });
    rows.forEach((o: any) => { const c = String(o._seller ?? o.vendedor_codigo ?? '').trim(); if (c && (!allowed || allowed.has(c)) && !map.has(c)) map.set(c, `Vendedor ${c}`); });
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [sellers, rows, allowedSellerCodes]);

  const filteredRows = useMemo(() => {
    const start = periodStart(period);
    const p = parseOrderSearch(search);
    return rows.filter((o: any) => {
      const c = (clients as any)[String(o.cliente_codigo).trim()];
      if (!matchesOrderSearch(p, [o.codigo, o.codigo_importacao, o._erp, o.cliente_codigo, o.nota_fiscal_numero, o.ordem_faturamento, o._name, o._city, c?.name, c?.nome_fantasia, c?.city],
        [c?.whatsapp, c?.telefone_geral_2, o._phone])) return false;
      if (statusF === 'todos' ? o.status === 'C' : o.status !== statusF) return false;
      if (sellerF !== 'todos' && String(o._seller ?? o.vendedor_codigo ?? '').trim() !== sellerF) return false;
      const d = String(o.data_emissao || '').slice(0, 10);
      if (start && (!d || d < start)) return false;
      if (period === 'mes_anterior' && d >= monthStart(0)) return false;
      return true;
    });
  }, [rows, statusF, sellerF, period, search, clients]);

  const total = filteredRows.reduce((a, o: any) => a + Number(o.valor_total || 0), 0);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Pesquisar cliente, fantasia, telefone, pedido, NF..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Select value={statusF} onValueChange={setStatusF}>
          <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            {(['L', 'N', 'S', 'F', 'C'] as const).map((k) => <SelectItem key={k} value={k}>{STATUS[k].label.replace(' (toque para editar/liberar)', '')}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger aria-label="Período"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(PERIODS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sellerF} onValueChange={setSellerF}>
          <SelectTrigger aria-label="Vendedor"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os vendedores</SelectItem>
            {sellerOptions.map(([c, n]) => <SelectItem key={c} value={c}>{n} ({c})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap gap-3">
          {(['L', 'N', 'S', 'F'] as const).map((k) => (
            <span key={k} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-full ${STATUS[k].cls}`} />{STATUS[k].label}</span>
          ))}
        </div>
        <p className="text-right">{filteredRows.length.toLocaleString('pt-BR')} Pedidos<br />{formatCurrency(total)}</p>
      </div>

      {isLoading ? <Loader2 className="mx-auto h-6 w-6 animate-spin" /> : error ? (
        <p className="py-8 text-center text-sm text-destructive">Não foi possível carregar os pedidos. <button className="underline" onClick={() => refetch()}>Tentar novamente</button></p>
      ) : filteredRows.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">Nenhum pedido encontrado.</p>
      ) : filteredRows.map((o: any) => {
        const c = (clients as any)[String(o.cliente_codigo).trim()];
        const st = STATUS[o.status] || STATUS.N;
        const mpzNumber = o._local ? null : mpzNumberOfErpOrder(o, mpzNumbers);
        return (
          <Card key={o.id} className={o._local && (o.codigo === 'OFFLINE' || !onLocalClick) ? '' : 'cursor-pointer hover:bg-muted/40'}
            onClick={() => { if (!o._local) setOpen({ ...o, _client: c }); else if (o.codigo !== 'OFFLINE') onLocalClick?.(o.id); }}>
            <CardContent className="flex justify-between gap-3 p-4">
              <div className="min-w-0 text-sm">
                <p className="font-semibold uppercase">{c?.name || o._name || `Cliente ${o.cliente_codigo}`}</p>
                <p className="text-muted-foreground">{c ? [c.city, c.uf].filter(Boolean).join(' - ') : o._city}</p>
                <p className="text-muted-foreground">{o._local
                  ? <>Pedido #{o.codigo}{o._erp && <b className="text-primary"> • ERP {o._erp}</b>}</>
                  : <>{mpzNumber && <>Pedido <b className="text-foreground">#{mpzNumber}</b> • </>}Pedido ERP: <b className="text-foreground">{o.codigo_importacao || o.codigo}</b></>} • Cliente {o.cliente_codigo}</p>
                {!o._local && o.ordem_faturamento && <p className="text-xs text-muted-foreground">OF {o.ordem_faturamento}</p>}
                <p className="text-muted-foreground">{fmtDate(o.data_emissao)}</p>
                <StockLogLink diff={logOf(o)} label={o._local ? `#${o.codigo}` : `ERP ${o.codigo_importacao || o.codigo}`} />
              </div>
              <div className="flex shrink-0 flex-col items-end justify-between gap-1">
                {o.nota_fiscal_numero && <span className="text-xs text-muted-foreground">NF {o.nota_fiscal_numero}</span>}
                <span title={st.label} className={`h-3 w-3 rounded-full ${st.cls}`} />
                <p className="font-bold">{formatCurrency(Number(o.valor_total))}</p>
              </div>
            </CardContent>
          </Card>
        );
      })}

      <OrderDetail order={open} onClose={() => setOpen(null)} cloneStore={cloneStore} storeName={storeName} />
    </div>
  );
}

const money = (v: unknown) => Number(v || 0);
/** Itens do pedido original do MPZ, no formato da tabela de itens do ERP. */
const mpzRows = (mpz: any) => ((mpz?.items as any[]) || []).map((it, i) => {
  const unit = money(it.price) * (1 - money(it.discountPercent) / 100);
  const variant = [it.size, it.color].filter(Boolean).join(' / ');
  return { id: `mpz-${i}`, produto_codigo: it.code || '', produto_descricao: `${it.name || ''}${variant ? ` (${variant})` : ''}`,
    quantidade: money(it.quantity), quantidade_faturada: null, valor_unitario: unit, valor_total: unit * money(it.quantity) };
});

function OrderDetail({ order, onClose, cloneStore, storeName }: { order: any | null; onClose: () => void; cloneStore?: CloneStore | null; storeName?: string }) {
  const { clone, busy } = useCloneOrder(cloneStore);
  // O monitor do ERP envia só o cabeçalho: os itens vêm do pedido original do MPZ quando ele existe.
  const { data: mpz = null, isLoading: mpzLoading } = useQuery({
    queryKey: ['erp-order-mpz', order?.store_id, order?.external_key],
    enabled: !!order,
    queryFn: () => findMpzOrderForErp(order.store_id, order),
  });
  const [pdfBusy, setPdfBusy] = useState(false);
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['erp-order-items', order?.store_id, order?.external_key],
    enabled: !!order,
    queryFn: async () => {
      const { data, error } = await supabase.from('erp_order_items').select('*')
        .eq('store_id', order.store_id).eq('order_key', order.external_key).order('produto_codigo');
      if (error) throw error;
      return data || [];
    },
  });
  const st = order ? STATUS[order.status] || STATUS.N : null;
  const fromMpz = items.length === 0 && !!mpz;
  const shown: any[] = items.length ? items : mpzRows(mpz);
  const loadingItems = isLoading || (items.length === 0 && mpzLoading);
  const pdf = async (mode: PdfDeliveryMode) => {
    setPdfBusy(true);
    try {
      // Pedido que nasceu no MPZ: o mesmo PDF das outras telas. Pedido só do ERP: montado com os itens sincronizados.
      const source = mpz || {
        status: 'confirmado', order_number: order.codigo_importacao || order.codigo, created_at: order.data_emissao,
        customer: { customerCode: order.cliente_codigo, name: order._client?.name || '', city: order._client?.city, uf: order._client?.uf },
        items: items.map((it: any) => ({ code: it.produto_codigo, name: it.produto_descricao, quantity: money(it.quantidade), price: money(it.valor_unitario) })),
        total: money(order.valor_total), observations: order.observacao,
      };
      await deliverOrderPdfFile(buildOrderPdfFile(source, storeName || ''), mode);
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível gerar o PDF');
    } finally {
      setPdfBusy(false);
    }
  };
  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        {order && (
          <>
            <DialogHeader><DialogTitle>{mpz?.order_number != null ? `Pedido #${mpz.order_number} • ` : ''}Pedido ERP {order.codigo_importacao || order.codigo}</DialogTitle></DialogHeader>
            <div className="grid gap-1 text-sm sm:grid-cols-2">
              <p><b>Cliente:</b> {order._client?.name || '-'} ({order.cliente_codigo})</p>
              <p><b>Emissão:</b> {fmtDate(order.data_emissao)}</p>
              <p><b>OF:</b> {order.ordem_faturamento || '—'}</p>
              <p><b>NF:</b> {order.nota_fiscal_numero || '—'}{order.data_faturamento ? ` (${fmtDate(order.data_faturamento)})` : ''}</p>
              <p className="flex items-center gap-2"><b>Status:</b> <span className={`h-2.5 w-2.5 rounded-full ${st!.cls}`} />{st!.label}</p>
              <p><b>Referência:</b> {order.codigo}</p>
              <p><b>Total:</b> {formatCurrency(Number(order.valor_total))}</p>
              {Number(order.valor_faturado) > 0 && <p><b>Faturado:</b> {formatCurrency(Number(order.valor_faturado))}</p>}
            </div>
            <StockLogLink diff={mpz?.items_diff} label={`ERP ${order.codigo_importacao || order.codigo}`} />
            <div className="flex flex-wrap justify-end gap-2">
              {shown.length > 0 && (<>
                <Button size="sm" variant="secondary" disabled={pdfBusy} onClick={() => pdf('preview')}><Eye className="mr-1 h-4 w-4" /> Ver PDF</Button>
                <Button size="sm" variant="outline" disabled={pdfBusy} onClick={() => pdf('download')}><FileDown className="mr-1 h-4 w-4" /> Baixar PDF</Button>
              </>)}
              {cloneStore && order.status !== 'C' && (
                <Button size="sm" variant="outline" disabled={busy || isLoading}
                  onClick={() => clone({ customerCode: order.cliente_codigo, erpOrder: order, erpItems: items }, onClose)}>
                  {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Copy className="mr-1 h-4 w-4" />} Clonar
                </Button>
              )}
            </div>
            {order.observacao && <p className="rounded bg-muted p-2 text-xs">{order.observacao}</p>}
            {fromMpz && <p className="text-xs text-muted-foreground">Itens do pedido #{mpz.order_number} feito no MPZ. As quantidades faturadas aparecem quando o ERP enviar os itens.</p>}
            {loadingItems ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : shown.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Itens ainda não sincronizados.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b text-left text-muted-foreground">
                    <th className="p-1">Código</th><th className="p-1">Produto</th><th className="p-1 text-right">Qtd</th>
                    <th className="p-1 text-right">Fat.</th><th className="p-1 text-right">Unit.</th><th className="p-1 text-right">Total</th>
                  </tr></thead>
                  <tbody>{shown.map((it: any) => (
                    <tr key={it.id} className="border-b">
                      <td className="p-1">{it.produto_codigo}</td><td className="p-1">{it.produto_descricao || ''}</td>
                      <td className="p-1 text-right">{Number(it.quantidade)}</td><td className="p-1 text-right">{it.quantidade_faturada == null ? '—' : Number(it.quantidade_faturada)}</td>
                      <td className="p-1 text-right">{formatCurrency(Number(it.valor_unitario))}</td>
                      <td className="p-1 text-right">{formatCurrency(Number(it.valor_total))}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
