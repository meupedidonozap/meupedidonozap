import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getVerifiedUser } from '@/lib/authSession';
import { supabase } from '@/integrations/supabase/client';
import { checkinPolicy } from '@/lib/checkinPolicy';
import { openVisitToFinish } from '@/lib/visitStatus';
import { isNetworkFailure } from '@/lib/networkFailure';
import { enqueueVisit, listVisitQueue, newVisitId, queuedVisitRow, updateQueuedVisit, type QueuedVisit } from '@/lib/visitQueue';

/** Dados extras para guardar o atendimento no aparelho quando não há internet (DiColore). */
export interface OfflineVisitInput {
  /** Já se sabe que não há conexão: guarda direto, sem tentar o servidor. */
  offline?: boolean;
  customerName: string;
  reference: { lat: number; lng: number } | null;
  radius: number;
}

export function useCheckinPolicy(storeId: string) {
  return useQuery({
    queryKey: ['checkin-policy', storeId],
    queryFn: async () => {
      const { data, error } = await supabase.from('stores').select('slug, settings').eq('id', storeId).single();
      if (error) throw error;
      const settings = data.settings as { maxCheckinDistanceMeters?: number; blockCheckinOutOfRange?: boolean } | null;
      return checkinPolicy(data.slug, settings?.maxCheckinDistanceMeters ?? 300, settings?.blockCheckinOutOfRange === true);
    },
    staleTime: 60_000,
  });
}

export interface CustomerVisit {
  id: string;
  store_id: string;
  seller_user_id: string;
  seller_code: string | null;
  customer_profile_id: string;
  checked_in_at: string;
  checked_out_at: string | null;
  checkin_lat: number | null;
  checkin_lng: number | null;
  checkout_lat: number | null;
  checkout_lng: number | null;
  distance_meters_at_checkin: number | null;
  checkout_reason: string | null;
  checkout_notes: string | null;
  duration_seconds: number | null;
}

export const DEFAULT_VISIT_REASONS = [
  'Venda realizada',
  'Orçamento entregue',
  'Apresentação de catálogo',
  'Cliente sem interesse no momento',
  'Responsável ausente',
  'Estabelecimento fechado',
  'Cobrança / financeiro',
  'Pós-venda / assistência',
];


export function useCustomerVisits(storeId: string | undefined, opts?: { onlyMine?: boolean; sinceIso?: string; untilIso?: string; enabled?: boolean }) {
  return useQuery({
    queryKey: ['customer-visits', storeId, opts?.onlyMine, opts?.sinceIso, opts?.untilIso],
    queryFn: async () => {
      if (!storeId) return [];
      let userId: string | null = null;
      if (opts?.onlyMine) {
        const { data: { user } } = await getVerifiedUser();
        if (!user) throw new Error('Entre novamente para consultar seus atendimentos.');
        userId = user?.id ?? null;
      }
      const all: any[] = [];
      for (let from = 0; from < 20000; from += 1000) {
        let q = supabase
          .from('customer_visits')
          .select('*')
          .eq('store_id', storeId)
          .order('checked_in_at', { ascending: false })
          .order('id')
          .range(from, from + 999);
        if (opts?.sinceIso) q = q.gte('checked_in_at', opts.sinceIso);
        if (opts?.untilIso) q = q.lt('checked_in_at', opts.untilIso);
        if (userId) q = q.eq('seller_user_id', userId);
        const { data, error } = await q;
        if (error) throw error;
        all.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return all as CustomerVisit[];
    },
    enabled: !!storeId && opts?.enabled !== false,
  });
}

export interface OpenVisitToFinish { visit: CustomerVisit; customerName: string }

/** Check-in do próprio usuário ainda sem checkout nesta loja, lido na hora do toque. */
export async function fetchMyOpenVisit(storeId: string): Promise<OpenVisitToFinish | null> {
  const { data: { user }, error: authErr } = await getVerifiedUser();
  if (authErr || !user) throw new Error('Sessão expirada. Faça login novamente.');
  const { data, error } = await supabase.from('customer_visits').select('*')
    .eq('store_id', storeId).eq('seller_user_id', user.id).is('checked_out_at', null)
    .order('checked_in_at').limit(50);
  if (error) throw error;
  const visit = openVisitToFinish((data ?? []) as CustomerVisit[]);
  if (!visit) return null;
  const { data: customer } = await supabase.from('customer_profiles').select('name')
    .eq('store_id', storeId).eq('id', visit.customer_profile_id).maybeSingle();
  return { visit, customerName: customer?.name || 'outro cliente' };
}

export function useCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      storeId: string;
      customerProfileId: string;
      sellerCode: string | null;
      /** null só no check-in guardado sem internet e sem GPS. */
      lat: number | null;
      lng: number | null;
      distanceMeters: number | null;
      outOfRangeReason?: string | null;
      outOfRangeNotes?: string | null;
      queue?: OfflineVisitInput;
    }) => {
      const { data: { user }, error: authErr } = await getVerifiedUser();
      if (authErr || !user) throw new Error('Sessão expirada. Faça login novamente.');
      const id = newVisitId();
      const checkedInAt = new Date().toISOString();
      const hasPosition = input.lat != null && input.lng != null;
      if (!input.queue?.offline && hasPosition) {
        const { data, error } = await supabase
          .from('customer_visits')
          .insert({
            id,
            store_id: input.storeId,
            seller_user_id: user.id,
            seller_code: input.sellerCode,
            customer_profile_id: input.customerProfileId,
            checked_in_at: checkedInAt,
            checkin_lat: input.lat,
            checkin_lng: input.lng,
            distance_meters_at_checkin: Math.round(input.distanceMeters ?? 0),
            out_of_range_reason: input.outOfRangeReason ?? null,
            out_of_range_notes: input.outOfRangeNotes ?? null,
          })
          .select()
          .single();
        if (!error) return data as CustomerVisit;
        // Recusa do servidor aparece para o vendedor; só queda de rede vai para o aparelho.
        if (!input.queue || !isNetworkFailure(error)) throw error;
      }
      if (!input.queue) throw new Error('Localização GPS válida é obrigatória no check-in.');
      const item: QueuedVisit = {
        id, storeId: input.storeId, userId: user.id, customerProfileId: input.customerProfileId,
        customerName: input.queue.customerName, sellerCode: input.sellerCode, checkedInAt,
        lat: input.lat, lng: input.lng, distanceMeters: input.distanceMeters,
        reference: input.queue.reference, radius: input.queue.radius,
        outOfRangeReason: input.outOfRangeReason ?? null, outOfRangeNotes: input.outOfRangeNotes ?? null,
        checkinSent: false, status: 'queued',
      };
      await enqueueVisit(item);
      return queuedVisitRow(item) as unknown as CustomerVisit & { pending?: boolean };
    },
    onSuccess: (v) => {
      // The DiColore trigger persists the GPS point only when the customer had none.
      const policy = qc.getQueryData<ReturnType<typeof checkinPolicy>>(['checkin-policy', v.store_id]);
      if (policy?.fixesPoint) {
        for (const key of ['checkin-customers', 'atendimento-customers']) {
          qc.setQueriesData({ queryKey: [key, v.store_id] }, (rows: unknown) =>
            Array.isArray(rows) ? rows.map(c => c.id === v.customer_profile_id && c.geo_lat == null ? { ...c, geo_lat: v.checkin_lat, geo_lng: v.checkin_lng } : c) : rows);
          qc.invalidateQueries({ queryKey: [key, v.store_id] });
        }
        qc.invalidateQueries({ queryKey: ['customer-geo-changes', v.store_id] });
      }
      qc.invalidateQueries({ queryKey: ['customer-visits', v.store_id] });
    },
  });
}

export function useCheckOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      visitId: string;
      lat: number | null;
      lng: number | null;
      reason?: string;
      notes?: string;
      checkedInAt?: string;
      queue?: OfflineVisitInput & { storeId: string; customerProfileId: string; sellerCode: string | null };
    }) => {
      const now = new Date();
      const duration = input.checkedInAt
        ? Math.max(0, Math.round((now.getTime() - new Date(input.checkedInAt).getTime()) / 1000))
        : null;
      const checkout = { at: now.toISOString(), lat: input.lat, lng: input.lng, reason: input.reason ?? null, notes: input.notes ?? null };
      // Entrada ainda guardada no aparelho: a saída segue junto com ela quando houver internet.
      const queued = (await listVisitQueue()).find(q => q.id === input.visitId);
      if (queued) {
        await updateQueuedVisit(queued.id, { checkout, status: 'queued', lastError: undefined });
        return queuedVisitRow({ ...queued, checkout }) as unknown as CustomerVisit & { pending?: boolean };
      }
      const saveLater = async () => {
        const { data: { user } } = await getVerifiedUser();
        if (!user || !input.queue || !input.checkedInAt) throw new Error('Sem internet: não foi possível guardar a saída neste aparelho.');
        const item: QueuedVisit = {
          id: input.visitId, storeId: input.queue.storeId, userId: user.id, customerProfileId: input.queue.customerProfileId,
          customerName: input.queue.customerName, sellerCode: input.queue.sellerCode, checkedInAt: input.checkedInAt,
          lat: null, lng: null, distanceMeters: null, reference: input.queue.reference, radius: input.queue.radius,
          checkinSent: true, checkout, status: 'queued',
        };
        await enqueueVisit(item);
        return queuedVisitRow(item) as unknown as CustomerVisit & { pending?: boolean };
      };
      if (input.queue?.offline) return saveLater();
      const { data, error } = await supabase
        .from('customer_visits')
        .update({
          checked_out_at: now.toISOString(),
          checkout_lat: input.lat,
          checkout_lng: input.lng,
          checkout_reason: input.reason ?? null,
          checkout_notes: input.notes ?? null,
          duration_seconds: duration,
        })
        .eq('id', input.visitId)
        .select()
        .single();
      if (error && input.queue && isNetworkFailure(error)) return saveLater();
      if (error) throw error;
      return data as CustomerVisit;
    },
    onSuccess: (v) => {
      qc.invalidateQueries({ queryKey: ['customer-visits', v.store_id] });
    },
  });
}

/** Visita em aberto do vendedor logado na loja. */
export function useOpenVisit(storeId: string | undefined) {
  return useQuery({
    queryKey: ['open-visit', storeId],
    queryFn: async () => {
      const { data: { user } } = await getVerifiedUser();
      if (!user) return null;
      const { data, error } = await supabase
        .from('customer_visits')
        .select('*')
        .eq('store_id', storeId!)
        .eq('seller_user_id', user.id)
        .is('checked_out_at', null)
        .order('checked_in_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as CustomerVisit | null;
    },
    enabled: !!storeId,
    refetchInterval: 60_000,
  });
}

export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  if (m > 0) return `${m}min ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}


export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const { data, error } = await supabase.functions.invoke('geocode-address', { body: { address } });
  if (error) return null;
  if (data && typeof data.lat === 'number' && typeof data.lng === 'number') {
    return { lat: data.lat, lng: data.lng };
  }
  return null;
}

export async function saveCustomerGeo(customerProfileId: string, lat: number, lng: number) {
  await supabase.from('customer_profiles').update({ geo_lat: lat, geo_lng: lng }).eq('id', customerProfileId);
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('geocode-address', { body: { lat, lng } });
  if (error || !data?.formatted) return null;
  return String(data.formatted);
}

export const OUT_OF_RANGE_REASONS = [
  'Localização do cliente estava errada',
  'Cliente mudou de endereço',
  'Atendimento em outro local (feira/evento)',
  'Sinal de GPS impreciso',
  'Outro',
];

export interface GeoChange {
  id: string;
  store_id: string;
  customer_profile_id: string;
  visit_id: string | null;
  changed_by: string;
  seller_name: string | null;
  seller_code: string | null;
  customer_name: string | null;
  customer_code: string | null;
  old_address: string | null;
  old_lat: number | null;
  old_lng: number | null;
  new_lat: number;
  new_lng: number;
  new_address: string | null;
  distance_meters: number | null;
  reason: string | null;
  notes: string | null;
  created_at: string;
}

export async function logGeoChange(input: Omit<GeoChange, 'id' | 'created_at' | 'changed_by' | 'seller_name'> & { seller_name?: string | null }) {
  const { data: { user } } = await getVerifiedUser();
  if (!user) throw new Error('Sessão expirada.');
  let sellerName = input.seller_name ?? null;
  if (!sellerName) {
    const { data: su } = await supabase.from('store_users').select('name').eq('user_id', user.id).eq('store_id', input.store_id).maybeSingle();
    sellerName = su?.name || user.email || null;
  }
  const { error } = await supabase.from('customer_geo_changes').insert({ ...input, changed_by: user.id, seller_name: sellerName });
  if (error) throw error;
}

export function useGeoChanges(storeId: string | undefined, sinceIso?: string) {
  return useQuery({
    queryKey: ['customer-geo-changes', storeId, sinceIso],
    queryFn: async () => {
      let q = supabase.from('customer_geo_changes').select('*').eq('store_id', storeId!).order('created_at', { ascending: false }).limit(1000);
      if (sinceIso) q = q.gte('created_at', sinceIso);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as GeoChange[];
    },
    enabled: !!storeId,
  });
}