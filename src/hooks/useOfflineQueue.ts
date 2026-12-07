import { useCallback, useEffect, useRef, useState } from 'react';
import { getVerifiedUser } from '@/lib/authSession';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  listQueueForStore,
  removeFromQueue,
  subscribeQueue,
  updateQueued,
  isOnline,
  type QueuedOrder,
} from '@/lib/offlineQueue';

// Uma remessa por vez no aparelho, mesmo com o cartão de pendentes aberto em duas telas.
let sending = false;

async function sendOne(item: QueuedOrder): Promise<void> {
  const order = item.payload;
  const { data: { user: authUser } } = await getVerifiedUser();
  // Sem conta confirmada o pedido fica na fila: nunca é gravado sem responsável.
  if (!authUser) throw new Error('Aguardando conexão para confirmar sua conta.');
  const userId = authUser.id;

  // Idempotência: se já foi gravado antes (retry), não duplica
  const { data: existing, error: existingError } = await (supabase as any)
    .from('orders')
    .select('id')
    .eq('store_id', order.storeId)
    .eq('client_order_id', item.id)
    .maybeSingle();
  if (existing) return;
  if (existingError) throw existingError;

  const { error } = await (supabase as any).from('orders').insert({
    store_id: order.storeId,
    customer: order.customer as any,
    items: order.items as any,
    subtotal: order.subtotal,
    discount: order.discount,
    delivery_fee: order.deliveryFee,
    total: order.total,
    payment_method: order.paymentMethod,
    delivery_shift: order.deliveryShift,
    observations: order.observations || null,
    status: order.status,
    user_id: userId,
    origem: order.origem || 'web',
    client_order_id: item.id,
    ...((order as any).stockLog?.length ? { stock_log: (order as any).stockLog } : {}),
  });
  if (error) {
    // 23505 = violação de unicidade → pedido já existe no servidor
    if ((error as any).code === '23505') return;
    throw error;
  }
}

export function useOfflineQueue(storeId: string | undefined) {
  const qc = useQueryClient();
  const [queue, setQueue] = useState<QueuedOrder[]>([]);
  const [syncing, setSyncing] = useState(false);
  const running = useRef(false);

  const refresh = useCallback(async () => {
    setQueue(await listQueueForStore(storeId));
  }, [storeId]);

  useEffect(() => {
    void refresh();
    const unsub = subscribeQueue(() => { void refresh(); });
    return () => { unsub(); };
  }, [refresh]);

  const sync = useCallback(async () => {
    if (running.current || sending || !isOnline()) return;
    running.current = true;
    sending = true;
    setSyncing(true);
    try {
      // Inclui itens que ficaram em "enviando" se o aplicativo fechou no meio: o envio é idempotente.
      const pending = await listQueueForStore(storeId);
      let sent = 0;
      for (const item of pending) {
        await updateQueued(item.id, { status: 'sending' });
        try {
          await sendOne(item);
          await removeFromQueue(item.id);
          sent++;
        } catch (err: any) {
          await updateQueued(item.id, {
            status: 'error',
            attempts: (item.attempts || 0) + 1,
            lastError: err?.message || String(err),
          });
        }
      }
      if (sent > 0) { qc.invalidateQueries({ queryKey: ['orders'] }); qc.invalidateQueries({ queryKey: ['seller-orders'] }); }
      return sent;
    } finally {
      sending = false;
      running.current = false;
      setSyncing(false);
      void refresh();
    }
  }, [qc, refresh, storeId]);

  // Sincroniza ao montar, ao voltar a conexão e periodicamente
  useEffect(() => {
    void sync();
    const onOnline = () => { void sync(); };
    window.addEventListener('online', onOnline);
    const t = setInterval(() => { void sync(); }, 30_000);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(t);
    };
  }, [sync]);

  return { queue, syncing, sync, refresh, remove: removeFromQueue };
}