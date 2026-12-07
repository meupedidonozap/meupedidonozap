import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { listVisitQueue, removeQueuedVisit, subscribeVisitQueue, type QueuedVisit } from '@/lib/visitQueue';
import { syncVisitQueue } from '@/lib/visitSync';
import { storedAuthUser } from '@/lib/authSession';

/** Atendimentos guardados neste aparelho para a conta atual, enviados quando a internet volta. */
export function useVisitQueue(storeId: string | undefined) {
  const qc = useQueryClient();
  const [queue, setQueue] = useState<QueuedVisit[]>([]);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    const userId = storedAuthUser()?.id;
    setQueue(storeId && userId ? await listVisitQueue(storeId, userId) : []);
  }, [storeId]);

  useEffect(() => {
    void refresh();
    return subscribeVisitQueue(() => { void refresh(); });
  }, [refresh]);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const sent = await syncVisitQueue(storeId);
      if (sent > 0) {
        for (const key of ['customer-visits', 'open-visit', 'checkin-customers', 'atendimento-customers', 'customer-geo-changes']) {
          qc.invalidateQueries({ queryKey: [key, storeId] });
        }
      }
      return sent;
    } finally {
      setSyncing(false);
      void refresh();
    }
  }, [qc, refresh, storeId]);

  // Envia ao abrir, quando a conexão volta, ao retomar o aplicativo e a cada 30 segundos.
  useEffect(() => {
    void sync();
    const run = () => { void sync(); };
    const onVisible = () => { if (document.visibilityState === 'visible') run(); };
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(run, 30_000);
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [sync]);

  return { queue, syncing, sync, remove: removeQueuedVisit };
}
