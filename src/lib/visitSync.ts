import { supabase } from '@/integrations/supabase/client';
import { getVerifiedUser } from './authSession';
import { getCurrentPosition } from './geo';
import { hasConnection, isNetworkFailure } from './networkFailure';
import {
  lateGpsCheckin, listVisitQueue, removeQueuedVisit, updateQueuedVisit, visitCheckoutPatch, visitInsertRow,
  type QueuedVisit,
} from './visitQueue';

let running = false;

async function sendVisit(item: QueuedVisit): Promise<'sent' | 'waiting'> {
  let current = item;
  if (!current.checkinSent) {
    if (current.lat == null || current.lng == null) {
      // Check-in guardado sem GPS: tenta a posição agora que há sinal.
      let position: { lat: number; lng: number };
      try { position = await getCurrentPosition(); } catch { return 'waiting'; }
      const late = lateGpsCheckin(current, position);
      current = { ...current, ...late };
      await updateQueuedVisit(current.id, late);
    }
    const { error } = await supabase.from('customer_visits').insert(visitInsertRow(current) as never);
    // 23505: esta visita já chegou ao servidor numa tentativa anterior.
    if (error && (error as { code?: string }).code !== '23505') throw error;
    if (error && current.checkout) {
      const { error: outError } = await supabase.from('customer_visits').update(visitCheckoutPatch(current) as never).eq('id', current.id).select('id').single();
      if (outError) throw outError;
    }
    return 'sent';
  }
  if (current.checkout) {
    const { error } = await supabase.from('customer_visits').update(visitCheckoutPatch(current) as never).eq('id', current.id).select('id').single();
    if (error) throw error;
  }
  return 'sent';
}

/**
 * Envia os atendimentos guardados desta conta, na ordem em que foram feitos.
 * Queda de rede interrompe e mantém tudo na fila; recusa do servidor fica
 * registrada no item para o vendedor ver, sem perder os demais.
 */
export async function syncVisitQueue(storeId: string | undefined): Promise<number> {
  if (running || !storeId) return 0;
  running = true;
  try {
    const all = await listVisitQueue(storeId);
    if (!all.length || !(await hasConnection())) return 0;
    const { data: { user } } = await getVerifiedUser();
    if (!user) return 0;
    const mine = all.filter(q => q.userId === user.id).sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt));
    let sent = 0;
    for (const item of mine) {
      try {
        if (await sendVisit(item) === 'sent') { await removeQueuedVisit(item.id); sent++; }
      } catch (error) {
        if (isNetworkFailure(error)) break;
        await updateQueuedVisit(item.id, { status: 'error', lastError: (error as { message?: string })?.message || 'Falha ao enviar' });
      }
    }
    return sent;
  } finally {
    running = false;
  }
}
