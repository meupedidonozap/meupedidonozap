import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { BLOCKED_HELP, customerPushState, enableCustomerPush, markPushAsked, shouldAutoAsk, unsupportedHelp, wasPushAsked } from '@/lib/customerPush';

/**
 * Atalho do cliente para ativar as notificações: confere a cada entrada se este aparelho já recebe avisos;
 * se não, mostra o sino no topo e, na primeira vez, abre o pedido de ativação.
 */
export default function CustomerPushShortcut({ storeId, userId }: { storeId: string; userId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: state } = useQuery({
    queryKey: ['customer-push-state', storeId, userId],
    queryFn: customerPushState,
    staleTime: 0,
  });

  useEffect(() => {
    if (!shouldAutoAsk(state, wasPushAsked(storeId, userId))) return;
    markPushAsked(storeId, userId);
    setOpen(true);
  }, [state, storeId, userId]);

  if (!state || state === 'active') return null;

  const enable = async () => {
    setBusy(true);
    try {
      await enableCustomerPush(storeId);
      toast.success('Notificações ativadas neste aparelho.');
      setOpen(false);
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível ativar as notificações.', { duration: 10000 });
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ['customer-push-state', storeId, userId] });
      qc.invalidateQueries({ queryKey: ['customer-push', storeId] });
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-full border-destructive/50 px-3 text-destructive"
        aria-label="Ativar notificações" onClick={() => setOpen(true)}>
        <BellOff className="h-4 w-4" /> Ativar avisos
      </Button>
      <Dialog open={open} onOpenChange={(v) => { if (!busy) setOpen(v); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-primary" /> Ative as notificações</DialogTitle>
            <DialogDescription>
              Receba no seu aparelho o aviso quando um produto que você pediu voltar ao estoque e os lembretes das suas parcelas.
            </DialogDescription>
          </DialogHeader>
          {state === 'unsupported' && <p role="alert" className="text-sm">{unsupportedHelp()}</p>}
          {state === 'blocked' && <p role="alert" className="text-sm">{BLOCKED_HELP}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>{state === 'inactive' ? 'Agora não' : 'Fechar'}</Button>
            {state !== 'unsupported' && (
              <Button disabled={busy} onClick={() => void enable()}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Ativar
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
