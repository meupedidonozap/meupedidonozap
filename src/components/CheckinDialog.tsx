import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MapPin, Search, LogIn as LogInIcon, LogOut as LogOutIcon, ShoppingCart, History, Clock, UserPlus, Pencil } from 'lucide-react';
import SellerCustomerDialog from '@/components/SellerCustomerDialog';
import { customerTaxProfile } from '@/lib/customerTaxProfile';
import { isProspect } from '@/lib/customerClassification';
import { dayKey, periodBounds } from '@/lib/attendanceAnalytics';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { formatDateTime } from '@/lib/formatters';
import { haversineMeters, getCurrentPosition, GeoError, type Coords, type GeoErrorKind } from '@/lib/geo';
import {
  useCheckIn, useCheckOut, useCustomerVisits, geocodeAddress, saveCustomerGeo,
  DEFAULT_VISIT_REASONS, formatDuration, type CustomerVisit,
  OUT_OF_RANGE_REASONS, logGeoChange, reverseGeocode, fetchMyOpenVisit, type OpenVisitToFinish,
} from '@/hooks/useCustomerVisits';
import { isUnattendedCustomer, openVisitToFinish } from '@/lib/visitStatus';
import { hasConnection, isNetworkFailure } from '@/lib/networkFailure';
import { applyQueuedVisits } from '@/lib/visitQueue';
import { storedAuthUser } from '@/lib/authSession';
import { useVisitQueue } from '@/hooks/useVisitQueue';
import { checkinDecision, checkinDistance } from '@/lib/checkinPolicy';
import CheckinGuardDialogs from '@/components/CheckinGuardDialogs';
import { useCheckinPolicy } from '@/hooks/useCustomerVisits';
import CustomerFileDialog from '@/components/CustomerFileDialog';
import CustomersMap, { type MapPoint } from '@/components/CustomersMap';
import type { SellerCustomer } from '@/contexts/SellerContext';

interface CustomerRow {
  id: string;
  name: string;
  customer_code: string;
  cpf_cnpj: string;
  whatsapp: string;
  address: string;
  number: string;
  neighborhood: string;
  city: string;
  uf: string;
  cep: string;
  seller_code: string;
  price_table: number;
  geo_lat: number | null;
  geo_lng: number | null;
  ie?: string | null;
  nome_fantasia?: string | null;
  fisica_juridica?: string | null;
}

function fullAddress(c: CustomerRow) {
  return [
    [c.address, c.number].filter(Boolean).join(', '),
    c.neighborhood,
    [c.city, c.uf].filter(Boolean).join('/'),
    c.cep,
    'Brasil',
  ].filter(Boolean).join(' - ');
}

function useWalletCustomers(storeId: string | undefined, sellerCodes: string[], includeInactive = false) {
  return useQuery({
    queryKey: ['checkin-customers', storeId, sellerCodes.join(','), includeInactive],
    queryFn: async () => {
      const all: any[] = [];
      for (let from = 0; from < 20000; from += 1000) {
        let q = supabase
          .from('customer_profiles')
          .select('id, name, customer_code, cpf_cnpj, whatsapp, address, number, neighborhood, city, uf, cep, seller_code, price_table, geo_lat, geo_lng, ie, nome_fantasia, fisica_juridica, is_active')
          .eq('store_id', storeId!)
          .order('name')
          .order('id')
          .range(from, from + 999);
        if (sellerCodes.length > 0) q = q.in('seller_code', sellerCodes);
        const { data, error } = await q;
        if (error) throw error;
        all.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return (includeInactive ? all : all.filter(r => r.is_active !== false)) as (CustomerRow & { is_active?: boolean })[];
    },
    enabled: !!storeId,
  });
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeId: string;
  /** Com o slug, a tela oferece o cadastro de novo cliente. */
  storeSlug?: string;
  sellerCodes: string[];
  unvisitedPeriodDays: number;
  visitReasons: string[];
  maxDistanceMeters: number;
  /** Seleciona o cliente no Modo Vendedor após o check-in. */
  onCustomerSelected?: (c: SellerCustomer) => void;
  /** Check-in direto do cliente já selecionado, com a leitura de GPS iniciada no toque. */
  autoCheckin?: { customerId: string; position: Promise<Coords> } | null;
  onAutoCheckinHandled?: () => void;
}

export default function CheckinDialog({
  open, onOpenChange, storeId, storeSlug, sellerCodes,
  unvisitedPeriodDays, visitReasons, maxDistanceMeters, onCustomerSelected, autoCheckin, onAutoCheckinHandled,
}: Props) {
  const qc = useQueryClient();
  const { data: pointPolicy } = useCheckinPolicy(storeId);
  const [search, setSearch] = useState('');
  const enhanced = storeSlug === 'dicolore';
  const [tab, setTab] = useState('clientes');
  const [visitPeriod, setVisitPeriod] = useState('today');
  const visitDateTime = (iso: string) => enhanced ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : formatDateTime(iso);
  const today = dayKey(new Date().toISOString());
  const [customPeriod, setCustomPeriod] = useState({ from: today, to: today });
  const visitBounds = visitPeriod === 'custom' ? customPeriod : periodBounds(visitPeriod, today);
  const validVisitPeriod = Boolean(visitBounds.from && visitBounds.to && visitBounds.from <= visitBounds.to && visitBounds.to <= today);
  const visitEnd = validVisitPeriod ? new Date(Date.parse(visitBounds.to + 'T00:00:00-03:00') + 86400000).toISOString() : undefined;
  const [onlyUnvisited, setOnlyUnvisited] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [historyOf, setHistoryOf] = useState<CustomerRow | null>(null);
  const [checkoutVisit, setCheckoutVisit] = useState<CustomerVisit | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [fileOf, setFileOf] = useState<CustomerRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [askNew, setAskNew] = useState<SellerCustomer | null>(null);
  const [gpsHelp, setGpsHelp] = useState<{ kind: GeoErrorKind; customer: CustomerRow } | null>(null);
  const [view, setView] = useState<'lista' | 'mapa'>('lista');
  const [outRange, setOutRange] = useState<{ customer: CustomerRow; my: { lat: number; lng: number }; geo: { lat: number; lng: number }; dist: number } | null>(null);
  const [oorReason, setOorReason] = useState('');
  const [oorNotes, setOorNotes] = useState('');
  const [oorUpdateGeo, setOorUpdateGeo] = useState(true);
  const [oorSaving, setOorSaving] = useState(false);
  const [firstPoint, setFirstPoint] = useState<{ customer: CustomerRow; my: { lat: number; lng: number } } | null>(null);
  const [firstSaving, setFirstSaving] = useState(false);
  const [farPoint, setFarPoint] = useState<{ customer: CustomerRow; my: { lat: number; lng: number }; dist: number } | null>(null);
  const [farSaving, setFarSaving] = useState(false);
  const [blocked, setBlocked] = useState<{ customer: CustomerRow; dist: number } | null>(null);
  const [openElsewhere, setOpenElsewhere] = useState<OpenVisitToFinish | null>(null);
  const [geoBatch, setGeoBatch] = useState<{ done: number; total: number; ok: number } | null>(null);

  const { data: customers = [], isLoading } = useWalletCustomers(storeId, sellerCodes, enhanced);
  const sinceIso = useMemo(
    () => new Date(Date.now() - Math.max(unvisitedPeriodDays, 1) * 24 * 3600 * 1000).toISOString(),
    [unvisitedPeriodDays],
  );
  // Gestor/admin (sem carteira) enxerga visitas de toda a equipe.
  const onlyMine = sellerCodes.length > 0;
  const { data: serverPeriodVisits } = useCustomerVisits(storeId, { onlyMine, sinceIso });
  const { data: serverAllVisits } = useCustomerVisits(storeId, { onlyMine });
  // Atendimentos guardados no aparelho (sem internet) aparecem junto com os do servidor.
  const visitQueue = useVisitQueue(storeId);
  const offlineRef = useRef(false);
  const allVisits = useMemo(() => applyQueuedVisits(serverAllVisits ?? [], visitQueue.queue), [serverAllVisits, visitQueue.queue]);
  const periodVisits = useMemo(() => applyQueuedVisits(serverPeriodVisits ?? [], visitQueue.queue, { sinceIso }), [serverPeriodVisits, visitQueue.queue, sinceIso]);
  const { data: selectedVisits = [], isLoading: visitsLoading, isError: visitsError, refetch: retryVisits } = useCustomerVisits(storeId, {
    onlyMine, sinceIso: visitBounds.from + 'T00:00:00-03:00', untilIso: visitEnd,
    enabled: enhanced && tab === 'atendimentos' && validVisitPeriod,
  });

  const checkIn = useCheckIn();
  const checkOut = useCheckOut();

  const lastVisitByCustomer = useMemo(() => {
    const m = new Map<string, CustomerVisit>();
    for (const v of allVisits) if (!m.has(v.customer_profile_id)) m.set(v.customer_profile_id, v);
    return m;
  }, [allVisits]);

  const openVisitByCustomer = useMemo(() => {
    const m = new Map<string, CustomerVisit>();
    for (const v of allVisits) if (!v.checked_out_at && !m.has(v.customer_profile_id)) m.set(v.customer_profile_id, v);
    return m;
  }, [allVisits]);

  const visitedInPeriod = useMemo(
    () => new Set(periodVisits.map(v => v.customer_profile_id)),
    [periodVisits],
  );

  const todayCount = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return allVisits.filter(v => new Date(v.checked_in_at) >= start).length;
  }, [allVisits]);

  const filtered = useMemo(() => {
    let base = customers.filter(c => c.is_active !== false);
    if (enhanced) base = base.filter(c => isProspect(c.customer_code) === (tab === 'prospects'));
    if (onlyUnvisited) base = base.filter(c => isUnattendedCustomer(c.id, visitedInPeriod, openVisitByCustomer));
    const q = search.trim().toLowerCase();
    if (!q) return base.slice(0, 400);
    const digits = q.replace(/\D/g, '');
    return base.filter(c => {
      const hay = [c.name, c.customer_code, c.cpf_cnpj, c.whatsapp, c.city, c.uf, c.address].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(q)) return true;
      return digits.length >= 3 && hay.replace(/\D/g, '').includes(digits);
    }).slice(0, 400);
  }, [customers, onlyUnvisited, visitedInPeriod, openVisitByCustomer, search, enhanced, tab]);

  const mapPoints = useMemo<MapPoint[]>(() => filtered
    .filter(c => c.geo_lat != null && c.geo_lng != null)
    .map(c => ({
      id: c.id, lat: Number(c.geo_lat), lng: Number(c.geo_lng), title: c.name,
      subtitle: [c.customer_code ? `#${c.customer_code}` : 'PROSPECT', [c.city, c.uf].filter(Boolean).join('/')].filter(Boolean).join(' • '),
      status: openVisitByCustomer.has(c.id) ? 'open' : visitedInPeriod.has(c.id) ? 'visited' : 'pending',
    })), [filtered, openVisitByCustomer, visitedInPeriod]);

  const periodLabel = useMemo(() => {
    const from = new Date(Date.now() - unvisitedPeriodDays * 24 * 3600 * 1000);
    return `Não atendido de ${from.toLocaleDateString('pt-BR')} até ${new Date().toLocaleDateString('pt-BR')}`;
  }, [unvisitedPeriodDays]);

  // Cliente já escolhido na seleção: o check-in não deve substituir o cadastro oficial selecionado.
  const keepSelection = useRef<string | null>(null);
  const autoStarted = useRef<object | null>(null);
  useEffect(() => {
    if (!autoCheckin || !pointPolicy || autoStarted.current === autoCheckin) return;
    autoStarted.current = autoCheckin;
    void (async () => {
      try {
        const { data, error } = await supabase.from('customer_profiles')
          .select('id, name, customer_code, cpf_cnpj, whatsapp, address, number, neighborhood, city, uf, cep, seller_code, price_table, geo_lat, geo_lng')
          .eq('store_id', storeId).eq('id', autoCheckin.customerId).single();
        if (error) throw error;
        keepSelection.current = autoCheckin.customerId;
        await handleCheckIn(data as CustomerRow, autoCheckin.position);
      } catch (e: any) {
        toast.error(e.message || 'Não foi possível registrar o check-in.');
      } finally { onAutoCheckinHandled?.(); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCheckin, pointPolicy]);

  /** Check-in do cliente recém-cadastrado; o GPS já foi pedido no toque do "Sim". */
  async function checkInNew(customerId: string, position: Promise<Coords>) {
    try {
      const { data, error } = await supabase.from('customer_profiles')
        .select('id, name, customer_code, cpf_cnpj, whatsapp, address, number, neighborhood, city, uf, cep, seller_code, price_table, geo_lat, geo_lng')
        .eq('store_id', storeId).eq('id', customerId).single();
      if (error) throw error;
      await handleCheckIn(data as CustomerRow, position);
    } catch (e: any) {
      toast.error(e.message || 'Não foi possível registrar o check-in.');
    }
  }

  async function handleCheckIn(c: CustomerRow, started?: Promise<Coords>) {
    if (!pointPolicy) { toast.error('Aguarde carregar as configurações da loja.'); return; }
    if (!started && keepSelection.current !== c.id) keepSelection.current = null;
    setBusyId(c.id);
    // IMPORTANTE (Safari/iOS): o pedido de localização precisa sair no mesmo
    // gesto do toque. Por isso disparamos o GPS ANTES de qualquer await.
    let geoErr: GeoErrorKind = 'unavailable';
    const positionPromise = (started ?? getCurrentPosition()).catch((e) => {
      if (e instanceof GeoError) geoErr = e.kind;
      return null;
    });
    try {
      // DiColore: sem conexão o atendimento é guardado no aparelho e enviado quando o sinal voltar.
      const offline = pointPolicy.fixesPoint && !(await hasConnection());
      offlineRef.current = offline;
      if (pointPolicy.singleOpenVisit) {
        // Um check-in por vez: com outro aberto, pergunta se deseja finalizá-lo e não registra o novo.
        const openVisit = await findOpenVisit(offline);
        if (openVisit) { setOpenElsewhere(openVisit); return; }
      }
      let geo = c.geo_lat != null && c.geo_lng != null
        ? { lat: Number(c.geo_lat), lng: Number(c.geo_lng) }
        : pointPolicy.fixesPoint ? null : await geocodeAddress(fullAddress(c));

      const my = await positionPromise;
      if (!my) {
        // Sem internet e sem GPS: guarda no aparelho e registra com a posição de quando o sinal voltar.
        if (offline) { await finishCheckIn(c, null, null); return; }
        setGpsHelp({ kind: geoErr, customer: c }); return;
      }


      if (!geo && !pointPolicy.fixesPoint) {
        geo = my;
        await saveCustomerGeo(c.id, my.lat, my.lng);
        qc.invalidateQueries({ queryKey: ['checkin-customers', storeId] });
        toast.info('Local do cliente salvo pela sua posição atual.');
      }

      if (pointPolicy.fixesPoint) {
        // DiColore: ponto vazio pede confirmação; fora do raio a loja libera (aviso, log e novo ponto) ou bloqueia.
        const decision = checkinDecision(my, geo, maxDistanceMeters, pointPolicy.blocksOutOfRange);
        if (decision.kind === 'blocked') { setBlocked({ customer: c, dist: decision.distance }); return; }
        if (decision.kind === 'confirm-first-point') { setFirstPoint({ customer: c, my }); return; }
        if (decision.kind === 'out-of-range') { setFarPoint({ customer: c, my, dist: decision.distance }); return; }
        await finishCheckIn(c, my, decision.distance);
        return;
      }

      const dist = checkinDistance(my, geo);
      if (dist > maxDistanceMeters) {
        // Fora do raio: exige justificativa antes de registrar.
        setOorReason(''); setOorNotes(''); setOorUpdateGeo(true);
        if (geo) setOutRange({ customer: c, my, geo, dist });
        return;
      }
      await finishCheckIn(c, my, dist);
    } catch (e: any) {
      toast.error(e.message || 'Não foi possível registrar o check-in.');
    } finally {
      setBusyId(null);
    }
  }

  /** Check-in aberto do próprio usuário: servidor quando há conexão, aparelho quando não há. */
  async function findOpenVisit(offline: boolean): Promise<OpenVisitToFinish | null> {
    const myId = storedAuthUser()?.id;
    const local = () => {
      const visit = openVisitToFinish(allVisits.filter(v => v.seller_user_id === myId));
      return visit ? { visit, customerName: customers.find(c => c.id === visit.customer_profile_id)?.name || 'outro cliente' } : null;
    };
    if (offline) return local();
    try {
      const open = await fetchMyOpenVisit(storeId);
      // Saída já feita sem internet e ainda não enviada: essa visita está encerrada para o vendedor.
      if (open && !visitQueue.queue.some(q => q.id === open.visit.id && q.checkout)) return open;
      const waiting = visitQueue.queue.find(q => !q.checkinSent && !q.checkout);
      return waiting ? local() : null;
    } catch (e) {
      if (isNetworkFailure(e)) return local();
      throw e;
    }
  }

  async function finishCheckIn(
    c: CustomerRow, my: { lat: number; lng: number } | null, dist: number | null,
    oor?: { reason: string; notes: string },
  ) {
    const saved = await checkIn.mutateAsync({
      storeId,
      customerProfileId: c.id,
      sellerCode: c.seller_code || null,
      lat: my?.lat ?? null,
      lng: my?.lng ?? null,
      distanceMeters: dist,
      outOfRangeReason: oor?.reason ?? null,
      outOfRangeNotes: oor?.notes || null,
      queue: pointPolicy?.fixesPoint ? {
        offline: offlineRef.current, customerName: c.name, radius: maxDistanceMeters,
        reference: c.geo_lat != null && c.geo_lng != null ? { lat: Number(c.geo_lat), lng: Number(c.geo_lng) } : null,
      } : undefined,
    });
    const pending = !!(saved as { pending?: boolean }).pending;
    qc.invalidateQueries({ queryKey: ['open-visit', storeId] });
    if (keepSelection.current !== c.id) onCustomerSelected?.({
      id: c.id, name: c.name, customerCode: c.customer_code, whatsapp: c.whatsapp,
      cpfCnpj: c.cpf_cnpj, cep: c.cep, uf: c.uf, city: c.city, neighborhood: c.neighborhood,
      address: c.address, number: c.number, sellerCode: c.seller_code, storeId,
      priceTable: c.price_table,
    } as unknown as SellerCustomer);
    if (!pending) toast.success(`Check-in registrado em ${c.name}.`);
    else if (my) toast.info(`Sem internet: check-in em ${c.name} guardado no aparelho. Será enviado quando o sinal voltar.`, { duration: 8000 });
    else toast.info(`Sem internet e sem GPS: check-in em ${c.name} guardado no aparelho. Será registrado com a sua posição quando o sinal voltar.`, { duration: 10000 });
  }

  async function confirmFirstPoint() {
    if (!firstPoint) return;
    setFirstSaving(true);
    try {
      await finishCheckIn(firstPoint.customer, firstPoint.my, 0);
      setFirstPoint(null);
    } catch (e: any) {
      toast.error(e.message || 'Não foi possível registrar o check-in.');
    } finally {
      setFirstSaving(false);
    }
  }

  async function confirmFarPoint() {
    if (!farPoint) return;
    setFarSaving(true);
    try {
      await finishCheckIn(farPoint.customer, farPoint.my, farPoint.dist);
      qc.invalidateQueries({ queryKey: ['customer-geo-changes', storeId] });
      qc.invalidateQueries({ queryKey: ['checkin-customers', storeId] });
      toast.info('Ponto do cliente atualizado e ocorrência gravada no log de alterações de localização.');
      setFarPoint(null);
    } catch (e: any) {
      toast.error(e.message || 'Não foi possível registrar o check-in.');
    } finally {
      setFarSaving(false);
    }
  }

  async function confirmOutOfRange() {
    if (!outRange) return;
    if (!pointPolicy?.fixesPoint && !oorReason) { toast.error('Escolha a justificativa.'); return; }
    if (!pointPolicy?.fixesPoint && oorReason === 'Outro' && !oorNotes.trim()) { toast.error('Descreva a justificativa.'); return; }
    const { customer: c, my, geo, dist } = outRange;
    setOorSaving(true);
    try {
      await finishCheckIn(c, my, dist, { reason: oorReason, notes: oorNotes.trim() });
      if (oorUpdateGeo && !pointPolicy?.fixesPoint) {
        await saveCustomerGeo(c.id, my.lat, my.lng);
        const newAddress = await reverseGeocode(my.lat, my.lng).catch(() => null);
        await logGeoChange({
          store_id: storeId, customer_profile_id: c.id, visit_id: null,
          seller_code: c.seller_code || null, customer_name: c.name, customer_code: c.customer_code || null,
          old_address: fullAddress(c), old_lat: geo.lat, old_lng: geo.lng,
          new_lat: my.lat, new_lng: my.lng, new_address: newAddress,
          distance_meters: Math.round(dist), reason: oorReason, notes: oorNotes.trim() || null,
        }).catch((e) => toast.error('Localização salva, mas falhou o registro de auditoria: ' + e.message));
        qc.invalidateQueries({ queryKey: ['checkin-customers', storeId] });
        qc.invalidateQueries({ queryKey: ['customer-geo-changes', storeId] });
        toast.info('Nova localização do cliente gravada.');
      }
      setOutRange(null);
    } catch (e: any) {
      toast.error(e.message || 'Não foi possível registrar o check-in.');
    } finally {
      setOorSaving(false);
    }
  }

  async function geocodeBatch() {
    const pending = customers.filter(c => c.geo_lat == null || c.geo_lng == null);
    if (pending.length === 0) { toast.info('Todos os clientes já estão no mapa.'); return; }
    setGeoBatch({ done: 0, total: pending.length, ok: 0 });
    let ok = 0;
    for (let i = 0; i < pending.length; i++) {
      const c = pending[i];
      try {
        const g = await geocodeAddress(fullAddress(c));
        if (g) { await saveCustomerGeo(c.id, g.lat, g.lng); ok++; }
      } catch { /* segue */ }
      setGeoBatch({ done: i + 1, total: pending.length, ok });
      if ((i + 1) % 20 === 0) qc.invalidateQueries({ queryKey: ['checkin-customers', storeId] });
    }
    qc.invalidateQueries({ queryKey: ['checkin-customers', storeId] });
    toast.success(`${ok} de ${pending.length} clientes localizados.`);
    setGeoBatch(null);
  }

  function startOrder(c: CustomerRow) {
    onCustomerSelected?.({
      id: c.id, name: c.name, customerCode: c.customer_code, whatsapp: c.whatsapp, cpfCnpj: c.cpf_cnpj,
      cep: c.cep, uf: c.uf, city: c.city, neighborhood: c.neighborhood, address: c.address,
      number: c.number, sellerCode: c.seller_code, priceTable: c.price_table, storeId,
    } as unknown as SellerCustomer);
    onOpenChange(false);
  }

  function openCheckout(v: CustomerVisit) {
    setReason('');
    setNotes('');
    setCheckoutVisit(v);
  }

  async function confirmCheckout() {
    if (!checkoutVisit) return;
    if (!reason) { toast.error('Escolha o motivo/resultado da visita.'); return; }
    let my: { lat: number; lng: number } | null = null;
    try { my = await getCurrentPosition(); } catch { my = null; }
    try {
      const offline = !!pointPolicy?.fixesPoint && !(await hasConnection());
      const v = await checkOut.mutateAsync({
        queue: pointPolicy?.fixesPoint ? {
          offline, storeId, customerProfileId: checkoutVisit.customer_profile_id, sellerCode: checkoutVisit.seller_code,
          customerName: customers.find(c => c.id === checkoutVisit.customer_profile_id)?.name || 'Cliente',
          reference: null, radius: maxDistanceMeters,
        } : undefined,
        visitId: checkoutVisit.id,
        lat: my?.lat ?? null,
        lng: my?.lng ?? null,
        reason,
        notes: notes.trim() || undefined,
        checkedInAt: checkoutVisit.checked_in_at,
      });
      qc.invalidateQueries({ queryKey: ['open-visit', storeId] });
      if ((v as { pending?: boolean }).pending) toast.info(`Sem internet: saída guardada no aparelho (${formatDuration(v.duration_seconds)}). Será enviada quando o sinal voltar.`, { duration: 8000 });
      else toast.success(`Visita encerrada. Tempo total: ${formatDuration(v.duration_seconds)}.`);
      setCheckoutVisit(null);
    } catch (e: any) {
      toast.error(e.message || 'Não foi possível encerrar a visita.');
    }
  }

  const historyVisits = useMemo(
    () => (historyOf ? allVisits.filter(v => v.customer_profile_id === historyOf.id) : []),
    [historyOf, allVisits],
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-hidden flex flex-col">
          <DialogHeader><DialogTitle>Atendimento — Check-in de clientes</DialogTitle></DialogHeader>
          {visitQueue.queue.length > 0 && (
            <div role="status" className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-amber-400/60 bg-amber-50 px-3 py-2 text-sm dark:bg-amber-950/30">
              <span>{visitQueue.queue.length} atendimento(s) guardado(s) neste aparelho, aguardando internet.</span>
              <Button size="sm" variant="outline" disabled={visitQueue.syncing} onClick={async () => {
                const sent = await visitQueue.sync();
                if (sent) toast.success(`${sent} atendimento(s) enviado(s).`);
                else toast.info('Ainda sem conexão para enviar. O envio é automático quando o sinal voltar.');
              }}>Enviar agora</Button>
            </div>
          )}

          <Tabs value={tab} onValueChange={setTab} className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <TabsList className="w-full shrink-0">
              <TabsTrigger value="clientes" className="flex-1">Clientes</TabsTrigger>
              {enhanced && <TabsTrigger value="prospects" className="flex-1">Prospects</TabsTrigger>}
              <TabsTrigger value={enhanced ? 'atendimentos' : 'hoje'} className="flex-1">{enhanced ? 'Atendimentos' : `Visitas de hoje (${todayCount})`}</TabsTrigger>
            </TabsList>

            <TabsContent value={tab === 'prospects' ? 'prospects' : 'clientes'} className="mt-3 flex-1 min-h-0 overflow-hidden flex flex-col space-y-3 data-[state=inactive]:hidden">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Nome, código, cidade ou CNPJ..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  variant={onlyUnvisited ? 'default' : 'outline'}
                  className="cursor-pointer"
                  onClick={() => setOnlyUnvisited(v => !v)}
                >
                  {periodLabel} {onlyUnvisited ? '✕' : ''}
                </Badge>
                <span className="text-xs text-muted-foreground">{filtered.length} {tab === 'prospects' ? 'prospects' : 'clientes'}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={view === 'lista' ? 'default' : 'outline'} onClick={() => setView('lista')}>Lista</Button>
                <Button size="sm" variant={view === 'mapa' ? 'default' : 'outline'} onClick={() => setView('mapa')}>
                  <MapPin className="mr-1 h-4 w-4" /> Mapa
                </Button>
                {storeSlug && (
                  <Button size="sm" variant="outline" className="ml-auto" onClick={() => setCreating(true)}>
                    <UserPlus className="mr-1 h-4 w-4" /> Novo cliente
                  </Button>
                )}
                {view === 'mapa' && (
                  <Button size="sm" variant="outline" onClick={geocodeBatch} disabled={!!geoBatch}>
                    {geoBatch ? <><Loader2 className="mr-1 h-4 w-4 animate-spin" /> {geoBatch.done}/{geoBatch.total}</> : `Localizar ${customers.filter(c => c.geo_lat == null).length} clientes sem ponto`}
                  </Button>
                )}
              </div>

              {view === 'mapa' && (
                <div className="flex-1 min-h-[360px] rounded-md border overflow-hidden flex flex-col">
                  <div className="h-[55vh] min-h-[320px]">
                    <CustomersMap
                      points={mapPoints}
                      renderActions={(id) => {
                        const c = filtered.find(x => x.id === id);
                        if (!c) return null;
                        const openV = openVisitByCustomer.get(c.id);
                        return (
                          <div className="flex flex-col gap-1 pt-1">
                            {openV ? (
                              <Button size="sm" variant="destructive" onClick={() => openCheckout(openV)}>Fazer Checkout</Button>
                            ) : (
                              <Button size="sm" onClick={() => handleCheckIn(c)} disabled={busyId === c.id}>Fazer Checkin</Button>
                            )}
                            <Button size="sm" variant="outline" asChild>
                              <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${c.geo_lat},${c.geo_lng}`}>Como chegar</a>
                            </Button>
                          </div>
                        );
                      }}
                    />
                  </div>
                  <p className="p-2 text-xs text-muted-foreground border-t">
                    {mapPoints.length} no mapa • {filtered.length - mapPoints.length} sem localização •
                    <span className="text-destructive"> ● sem visita</span> • <span style={{ color: 'hsl(142 70% 40%)' }}>● visitado</span> • <span style={{ color: 'hsl(217 90% 55%)' }}>● em andamento</span>
                  </p>
                </div>
              )}

              <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain rounded-md border [scrollbar-width:thin] [scrollbar-gutter:stable] ${view === 'mapa' ? 'hidden' : ''}`}>
                {isLoading ? (
                  <div className="flex h-32 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>
                ) : filtered.length === 0 ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">Nenhum cliente encontrado.</p>
                ) : (
                  <div className="divide-y">
                    {filtered.map(c => {
                      const last = lastVisitByCustomer.get(c.id);
                      const openV = openVisitByCustomer.get(c.id);
                      return (
                        <div key={c.id} className="p-3 space-y-2">
                          <div role="button" tabIndex={0} className="cursor-pointer rounded hover:bg-muted/50" onClick={() => setFileOf(c)} onKeyDown={e => e.key === 'Enter' && setFileOf(c)}>
                            <p className="text-sm font-semibold text-primary underline-offset-2 hover:underline">{c.name}{!String(c.customer_code || '').trim() && <Badge variant="secondary" className="ml-2 text-[10px]">PROSPECT</Badge>}</p>
                            <p className="text-xs text-muted-foreground">
                              {c.customer_code ? `#${c.customer_code} • ` : ''}{c.cpf_cnpj || '—'}
                            </p>
                            {customerTaxProfile({ cpfCnpj: c.cpf_cnpj, ie: c.ie, fisicaJuridica: c.fisica_juridica }).highlight && (
                              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span>IE: {c.ie}</span>
                                <Badge className="bg-success text-[10px] text-success-foreground hover:bg-success">PJ com IE • desconto</Badge>
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground">
                              {[c.city, c.uf].filter(Boolean).join('/')} {c.whatsapp ? `• ${c.whatsapp}` : ''}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Últ. atend.: {last ? formatDateTime(last.checked_in_at) : '—'}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {openV ? (
                              <Button size="sm" variant="destructive" onClick={() => openCheckout(openV)}>
                                <LogOutIcon className="mr-1 h-4 w-4" /> Fazer Checkout
                              </Button>
                            ) : (
                              <Button size="sm" onClick={() => handleCheckIn(c)} disabled={busyId === c.id}>
                                {busyId === c.id
                                  ? <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                                  : <MapPin className="mr-1 h-4 w-4" />}
                                Fazer Checkin
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant={openV ? 'default' : 'outline'}
                              className={openV ? 'bg-success text-success-foreground hover:bg-success/90' : undefined}
                              onClick={() => {
                                onCustomerSelected?.({
                                  id: c.id, name: c.name, customerCode: c.customer_code,
                                  whatsapp: c.whatsapp, cpfCnpj: c.cpf_cnpj, cep: c.cep, uf: c.uf,
                                  city: c.city, neighborhood: c.neighborhood, address: c.address,
                                  number: c.number, sellerCode: c.seller_code, priceTable: c.price_table,
                                  storeId,

                                } as unknown as SellerCustomer);
                                onOpenChange(false);
                              }}
                            >
                              <ShoppingCart className="mr-1 h-4 w-4" /> Novo Pedido
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setHistoryOf(c)}>
                              <History className="mr-1 h-4 w-4" /> Histórico
                            </Button>
                            {enhanced && isProspect(c.customer_code) && (
                              <Button size="sm" variant="outline" onClick={() => setEditingId(c.id)}>
                                <Pencil className="mr-1 h-4 w-4" /> Editar
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value={enhanced ? 'atendimentos' : 'hoje'} className="mt-3 flex-1 min-h-0 overflow-hidden flex flex-col gap-3 data-[state=inactive]:hidden">
              {enhanced && <>
                <Select value={visitPeriod} onValueChange={setVisitPeriod}>
                  <SelectTrigger aria-label="Período dos atendimentos"><SelectValue /></SelectTrigger>
                  <SelectContent>{[['today', 'Hoje'], ['yesterday', 'Ontem'], ['week', 'Esta semana'], ['previous-week', 'Semana passada'], ['month', 'Este mês'], ['previous', 'Mês passado'], ['custom', 'Selecionar datas']].map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                </Select>
                {visitPeriod === 'custom' && <div className="grid grid-cols-2 gap-2">
                  <div><Label htmlFor="visit-from">De</Label><Input id="visit-from" type="date" max={today} value={customPeriod.from} onChange={e => setCustomPeriod(p => ({ ...p, from: e.target.value }))} /></div>
                  <div><Label htmlFor="visit-to">Até</Label><Input id="visit-to" type="date" max={today} value={customPeriod.to} onChange={e => setCustomPeriod(p => ({ ...p, to: e.target.value }))} /></div>
                </div>}
                {validVisitPeriod ? <p className="text-xs text-muted-foreground">{visitBounds.from.split('-').reverse().join('/')} a {visitBounds.to.split('-').reverse().join('/')} • {selectedVisits.length} atendimentos</p> : <p className="text-sm text-destructive">Selecione um intervalo válido, sem datas futuras.</p>}
              </>}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain rounded-md border [scrollbar-width:thin] [scrollbar-gutter:stable]">
                {(() => {
                  const start = new Date(); start.setHours(0, 0, 0, 0);
                  if (enhanced && !validVisitPeriod) return null;
                  if (enhanced && visitsLoading) return <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>;
                  if (enhanced && visitsError) return <div className="p-6 text-center space-y-2"><p className="text-sm text-destructive">Não foi possível carregar os atendimentos.</p><Button variant="outline" onClick={() => void retryVisits()}>Tentar novamente</Button></div>;
                  const rows = enhanced ? selectedVisits : allVisits.filter(v => new Date(v.checked_in_at) >= start);
                  if (rows.length === 0) return <p className="p-6 text-center text-sm text-muted-foreground">{enhanced ? 'Nenhum atendimento registrado neste período.' : 'Nenhuma visita registrada hoje.'}</p>;
                  const nameById = new Map(customers.map(c => [c.id, c.name]));
                  const byId = new Map(customers.map(c => [c.id, c]));
                  return (
                    <div className="divide-y">
                      {rows.map(v => (
                        <div key={v.id} className="p-3 text-sm">
                          <p className="font-medium">{nameById.get(v.customer_profile_id) || 'Cliente'}{enhanced && byId.get(v.customer_profile_id) && isProspect(byId.get(v.customer_profile_id)?.customer_code) && <Badge variant="secondary" className="ml-2">PROSPECT</Badge>}</p>
                          <p className="text-xs text-muted-foreground">
                            Entrada {visitDateTime(v.checked_in_at)}
                            {v.checked_out_at ? ` • Saída ${visitDateTime(v.checked_out_at)}` : ' • em andamento'}
                          </p>
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {formatDuration(v.duration_seconds)}
                            {v.checkout_reason ? ` • ${v.checkout_reason}` : ''}
                          </p>
                          {v.checkout_notes && <p className="mt-1 text-xs whitespace-pre-wrap">{v.checkout_notes}</p>}
                          {!v.checked_out_at && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {byId.get(v.customer_profile_id) && (
                                <Button size="sm" className="bg-success text-success-foreground hover:bg-success/90" onClick={() => { const customer = byId.get(v.customer_profile_id); if (customer) startOrder(customer); }}>
                                  <ShoppingCart className="mr-1 h-4 w-4" /> Novo Pedido
                                </Button>
                              )}
                              <Button size="sm" variant="destructive" onClick={() => openCheckout(v)}>
                                <LogOutIcon className="mr-1 h-4 w-4" /> Fazer Checkout
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Checkout */}
      <Dialog open={!!checkoutVisit} onOpenChange={o => !o && setCheckoutVisit(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Encerrar visita (Checkout)</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {checkoutVisit && (
              <p className="text-xs text-muted-foreground">
                Entrada: {formatDateTime(checkoutVisit.checked_in_at)}
              </p>
            )}
            <div className="grid gap-1">
              <Label className="text-sm">Motivo / Resultado da visita *</Label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {(visitReasons.length ? visitReasons : DEFAULT_VISIT_REASONS).map(r => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Observações</Label>
              <Textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Resumo do atendimento..." />
            </div>
            <Button className="w-full" onClick={confirmCheckout} disabled={checkOut.isPending}>
              {checkOut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogInIcon className="mr-2 h-4 w-4" />}
              Registrar Checkout
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CustomerFileDialog customer={fileOf} storeId={storeId || ""} onClose={() => setFileOf(null)} onEdit={enhanced ? (c) => setEditingId(c.id) : undefined} />

      {storeSlug && enhanced && (
        <SellerCustomerDialog
          editCustomerId={editingId}
          open={!!editingId}
          onOpenChange={(o) => { if (!o) setEditingId(null); }}
          storeId={storeId}
          storeSlug={storeSlug}
          sellerCodes={sellerCodes}
          onSelected={() => undefined}
        />
      )}

      {storeSlug && (
        <SellerCustomerDialog
          createOnly
          open={creating}
          onOpenChange={setCreating}
          storeId={storeId}
          storeSlug={storeSlug}
          sellerCodes={sellerCodes}
          onSelected={(c) => {
            qc.invalidateQueries({ queryKey: ['checkin-customers', storeId] });
            setOnlyUnvisited(false);
            setSearch(c.name || '');
            if (enhanced) setTab(isProspect(c.customerCode) ? 'prospects' : 'clientes');
            setAskNew(c);
          }}
        />
      )}

      <AlertDialog open={!!askNew} onOpenChange={(o) => { if (!o) setAskNew(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deseja fazer check-in agora?</AlertDialogTitle>
            <AlertDialogDescription>
              Cliente cadastrado: {askNew?.name}. O check-in registra sua localização atual.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Não</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (!askNew) return;
              // O GPS é pedido no próprio toque (exigência do Safari/iOS).
              const position = getCurrentPosition();
              position.catch(() => undefined);
              toast.info('Obtendo sua localização para o check-in...');
              void checkInNew(askNew.id, position);
            }}>Sim</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Histórico */}
      <Dialog open={!!historyOf} onOpenChange={o => !o && setHistoryOf(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Histórico — {historyOf?.name}</DialogTitle></DialogHeader>
          <ScrollArea className="h-[340px] rounded-md border">
            {historyVisits.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Nenhuma visita registrada.</p>
            ) : (
              <div className="divide-y">
                {historyVisits.map(v => (
                  <div key={v.id} className="p-3 text-sm">
                    <p className="font-medium">{formatDateTime(v.checked_in_at)}</p>
                    <p className="text-xs text-muted-foreground">
                      Tempo: {formatDuration(v.duration_seconds)}
                      {v.checkout_reason ? ` • ${v.checkout_reason}` : ''}
                    </p>
                    {v.checkout_notes && <p className="mt-1 text-xs">{v.checkout_notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <Dialog open={!!gpsHelp} onOpenChange={(o) => !o && setGpsHelp(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Não foi possível obter sua localização</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            {gpsHelp?.kind === 'denied' && (
              <>
                <p className="font-medium text-destructive">O navegador está BLOQUEANDO a localização para este site (mesmo com o GPS ligado).</p>
                <div className="rounded-md border p-3 space-y-1">
                  <p className="font-semibold">Android (Chrome)</p>
                  <p>1. Toque no ícone à esquerda do endereço (cadeado / ajustes).</p>
                  <p>2. Toque em <b>Permissões</b> → <b>Localização</b> → <b>Permitir</b>.</p>
                  <p>3. Se não aparecer: Configurações do celular → Apps → Chrome → Permissões → Localização → <b>Permitir durante o uso</b>.</p>
                  <p>4. Se usa o ícone instalado: Chrome → ⋮ → Configurações → Configurações do site → Localização → remova o site de "Bloqueado".</p>
                </div>
                <div className="rounded-md border p-3 space-y-1">
                  <p className="font-semibold">iPhone (Safari)</p>
                  <p>1. Ajustes → Privacidade e Segurança → Serviços de Localização → <b>Ativado</b>.</p>
                  <p>2. Na mesma tela: <b>Sites do Safari</b> → <b>Durante o Uso</b>.</p>
                  <p>3. Ajustes → Safari → Localização → <b>Perguntar</b> ou <b>Permitir</b>.</p>
                </div>
                <p className="text-muted-foreground">Depois, feche e abra a página novamente e toque em "Tentar novamente".</p>
              </>
            )}
            {(gpsHelp?.kind === 'unavailable' || gpsHelp?.kind === 'timeout') && (
              <p>O aparelho não respondeu com a posição a tempo. Verifique se o GPS está ligado em <b>alta precisão</b>, vá para perto de uma janela ou área aberta e tente novamente.</p>
            )}
            {gpsHelp?.kind === 'insecure' && <p>Abra o sistema pelo endereço com <b>https://</b> para liberar a localização.</p>}
            {gpsHelp?.kind === 'unsupported' && <p>Este navegador não oferece localização. Use o Chrome (Android) ou Safari (iPhone).</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setGpsHelp(null)}>Fechar</Button>
            <Button onClick={() => { const c = gpsHelp!.customer; setGpsHelp(null); handleCheckIn(c); }}>
              <MapPin className="mr-1 h-4 w-4" /> Tentar novamente
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CheckinGuardDialogs
        firstPoint={firstPoint ? { name: firstPoint.customer.name, ...firstPoint.my } : null}
        saving={firstSaving}
        onConfirmFirstPoint={confirmFirstPoint}
        onCancelFirstPoint={() => setFirstPoint(null)}
        outOfRange={farPoint ? { name: farPoint.customer.name, distance: farPoint.dist } : null}
        outOfRangeSaving={farSaving}
        radius={maxDistanceMeters}
        onConfirmOutOfRange={confirmFarPoint}
        onCancelOutOfRange={() => setFarPoint(null)}
        blocked={blocked ? { name: blocked.customer.name, distance: blocked.dist } : null}
        onCloseBlocked={() => setBlocked(null)}
        openVisit={openElsewhere ? { name: openElsewhere.customerName, since: openElsewhere.visit.checked_in_at } : null}
        onCloseOpenVisit={() => setOpenElsewhere(null)}
        onFinishOpenVisit={() => { if (openElsewhere) openCheckout(openElsewhere.visit); setOpenElsewhere(null); }}
      />

      {/* Check-in fora do raio */}
      <Dialog open={!!outRange} onOpenChange={(o) => !o && !oorSaving && setOutRange(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Check-in fora do raio</DialogTitle></DialogHeader>
          {outRange && (
            <div className="space-y-3 text-sm">
              <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
                Você está a <b>{outRange.dist >= 1000 ? `${(outRange.dist / 1000).toFixed(1)} km` : `${Math.round(outRange.dist)} m`}</b> do local registrado de <b>{outRange.customer.name}</b> (limite {maxDistanceMeters} m). {pointPolicy?.fixesPoint ? 'Confirme para registrar neste ponto.' : 'Informe a justificativa para continuar.'}
              </p>
              <div className="grid gap-1">
                <Label>Justificativa {pointPolicy?.fixesPoint ? '(opcional)' : '*'}</Label>
                <Select value={oorReason} onValueChange={setOorReason}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {OUT_OF_RANGE_REASONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                <Label>Detalhes {oorReason === 'Outro' ? '*' : ''}</Label>
                <Textarea rows={3} value={oorNotes} onChange={e => setOorNotes(e.target.value)} />
              </div>
              {!pointPolicy?.fixesPoint && <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={oorUpdateGeo} onChange={e => setOorUpdateGeo(e.target.checked)} />
                <span>Gravar minha posição atual como nova localização deste cliente</span>
              </label>}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setOutRange(null)} disabled={oorSaving}>Cancelar</Button>
                <Button onClick={confirmOutOfRange} disabled={oorSaving}>
                  {oorSaving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Confirmar check-in
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
