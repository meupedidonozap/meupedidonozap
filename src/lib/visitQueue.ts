import { get, set } from 'idb-keyval';
import { haversineMeters } from './geo';

/** Atendimento (check-in e/ou check-out) guardado no aparelho até haver internet. */
export interface QueuedVisit {
  /** Id da visita: é o mesmo gravado no servidor, então reenviar nunca duplica. */
  id: string;
  storeId: string;
  userId: string;
  customerProfileId: string;
  customerName: string;
  sellerCode: string | null;
  checkedInAt: string;
  /** Sem posição: check-in feito sem internet e sem GPS, aguardando sinal. */
  lat: number | null;
  lng: number | null;
  distanceMeters: number | null;
  /** Ponto salvo do cliente e raio da loja no momento do check-in. */
  reference: { lat: number; lng: number } | null;
  radius: number;
  outOfRangeReason?: string | null;
  outOfRangeNotes?: string | null;
  /** true: a entrada já está no servidor e só falta enviar a saída. */
  checkinSent: boolean;
  checkout?: { at: string; lat: number | null; lng: number | null; reason: string | null; notes: string | null };
  status: 'queued' | 'error';
  lastError?: string;
}

export const NO_GPS_NOTE = 'Check-in feito sem internet e sem GPS; posição registrada quando o sinal voltou';

/**
 * Check-in guardado sem GPS: é registrado com a posição do momento em que o
 * sinal volta, mesmo longe do cliente (decisão da loja). A distância ao ponto
 * salvo e a observação acompanham a visita, e o servidor aplica a regra de
 * raio da loja (liberar com registro no log ou bloquear).
 */
export function lateGpsCheckin(item: Pick<QueuedVisit, 'reference' | 'outOfRangeNotes'>, position: { lat: number; lng: number }) {
  const distance = item.reference ? haversineMeters(position.lat, position.lng, item.reference.lat, item.reference.lng) : 0;
  return { lat: position.lat, lng: position.lng, distanceMeters: distance, outOfRangeNotes: [item.outOfRangeNotes, NO_GPS_NOTE].filter(Boolean).join(' — ') };
}

export function visitDuration(checkedInAt: string, checkedOutAt: string) {
  return Math.max(0, Math.round((new Date(checkedOutAt).getTime() - new Date(checkedInAt).getTime()) / 1000));
}

/** Linha enviada ao servidor; com a saída já feita, entrada e saída seguem juntas. */
export function visitInsertRow(item: QueuedVisit) {
  return {
    id: item.id,
    store_id: item.storeId,
    seller_user_id: item.userId,
    seller_code: item.sellerCode,
    customer_profile_id: item.customerProfileId,
    checked_in_at: item.checkedInAt,
    checkin_lat: item.lat,
    checkin_lng: item.lng,
    distance_meters_at_checkin: item.distanceMeters == null ? null : Math.round(item.distanceMeters),
    out_of_range_reason: item.outOfRangeReason ?? null,
    out_of_range_notes: item.outOfRangeNotes ?? null,
    ...(item.checkout ? visitCheckoutPatch(item) : {}),
  };
}

export function visitCheckoutPatch(item: QueuedVisit) {
  const c = item.checkout!;
  return {
    checked_out_at: c.at,
    checkout_lat: c.lat,
    checkout_lng: c.lng,
    checkout_reason: c.reason,
    checkout_notes: c.notes,
    duration_seconds: visitDuration(item.checkedInAt, c.at),
  };
}

type VisitRow = {
  id: string; store_id: string; seller_user_id: string; seller_code: string | null; customer_profile_id: string;
  checked_in_at: string; checked_out_at: string | null; checkin_lat: number | null; checkin_lng: number | null;
  checkout_lat: number | null; checkout_lng: number | null; distance_meters_at_checkin: number | null;
  checkout_reason: string | null; checkout_notes: string | null; duration_seconds: number | null;
};

/** Visita como a tela a mostra enquanto ainda não foi enviada. */
export function queuedVisitRow(item: QueuedVisit): VisitRow & { pending: true } {
  return {
    id: item.id, store_id: item.storeId, seller_user_id: item.userId, seller_code: item.sellerCode,
    customer_profile_id: item.customerProfileId, checked_in_at: item.checkedInAt,
    checkin_lat: item.lat, checkin_lng: item.lng, distance_meters_at_checkin: item.distanceMeters,
    checked_out_at: item.checkout?.at ?? null, checkout_lat: item.checkout?.lat ?? null, checkout_lng: item.checkout?.lng ?? null,
    checkout_reason: item.checkout?.reason ?? null, checkout_notes: item.checkout?.notes ?? null,
    duration_seconds: item.checkout ? visitDuration(item.checkedInAt, item.checkout.at) : null,
    pending: true,
  };
}

/**
 * Junta as visitas do servidor com o que está guardado no aparelho: check-ins
 * ainda não enviados entram na lista e saídas pendentes fecham a visita, para
 * a tela e a regra de um check-in aberto por vez valerem também sem internet.
 */
export function applyQueuedVisits<T extends { id: string; checked_in_at: string }>(visits: T[], queue: QueuedVisit[], opts?: { sinceIso?: string }): T[] {
  if (!queue.length) return visits;
  const byId = new Map(queue.map(q => [q.id, q]));
  const merged = visits.map(v => {
    const q = byId.get(v.id);
    return q?.checkout ? { ...v, ...visitCheckoutPatch(q), pending: true } as T : v;
  });
  const known = new Set(visits.map(v => v.id));
  const local = queue
    .filter(q => !q.checkinSent && !known.has(q.id) && (!opts?.sinceIso || q.checkedInAt >= opts.sinceIso))
    .map(q => queuedVisitRow(q) as unknown as T);
  return [...local, ...merged].sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at));
}

const KEY = 'offline_visit_queue_v1';
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => { try { l(); } catch { /* ouvinte isolado */ } });

export function subscribeVisitQueue(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

async function readAll(): Promise<QueuedVisit[]> {
  try {
    const stored = await get<QueuedVisit[]>(KEY);
    if (Array.isArray(stored)) return stored;
  } catch { /* cai no armazenamento simples */ }
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as QueuedVisit[]) : [];
  } catch { return []; }
}

async function writeAll(items: QueuedVisit[]) {
  try { await set(KEY, items); } catch { /* cai no armazenamento simples */ }
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* armazenamento indisponível */ }
  notify();
}

export async function listVisitQueue(storeId?: string, userId?: string): Promise<QueuedVisit[]> {
  const all = await readAll();
  return all.filter(q => (!storeId || q.storeId === storeId) && (!userId || q.userId === userId));
}

export function newVisitId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Navegadores antigos: UUID v4 gerado localmente.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export async function enqueueVisit(item: QueuedVisit) {
  const all = await readAll();
  await writeAll([...all.filter(q => q.id !== item.id), item]);
  return item;
}

export async function updateQueuedVisit(id: string, patch: Partial<QueuedVisit>) {
  const all = await readAll();
  await writeAll(all.map(q => (q.id === id ? { ...q, ...patch } : q)));
}

export async function removeQueuedVisit(id: string) {
  const all = await readAll();
  await writeAll(all.filter(q => q.id !== id));
}
