import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { pushSupported } from '@/hooks/usePushNotifications';
import { customerPushState, enableCustomerPush } from '@/lib/customerPush';

/** Cliente ativa avisos de parcelas (vencendo em 2 dias / atrasadas há mais de 2 dias). */
export default function CustomerPushCard({ storeId }: { storeId: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: active } = useQuery({
    queryKey: ['customer-push', storeId],
    queryFn: async () => (await customerPushState()) === 'active',
  });

  if (!pushSupported()) return null;

  const enable = async () => {
    setBusy(true);
    try {
      await enableCustomerPush(storeId);
      toast({ title: 'Avisos ativados', description: 'Você será avisado sobre parcelas a vencer e em atraso.' });
      qc.invalidateQueries({ queryKey: ['customer-push', storeId] });
      qc.invalidateQueries({ queryKey: ['customer-push-state', storeId] });
    } catch (e: any) {
      toast({ title: 'Não foi possível ativar', description: e.message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4 flex items-center gap-3 rounded-lg border bg-card p-3 text-sm">
      {active ? <BellRing className="h-5 w-5 text-primary" /> : <Bell className="h-5 w-5 text-muted-foreground" />}
      <div className="flex-1">
        <p className="font-medium">{active ? 'Avisos de parcelas ativados' : 'Receba avisos das suas parcelas'}</p>
        <p className="text-muted-foreground">2 dias antes do vencimento e quando houver atraso de mais de 2 dias.</p>
      </div>
      {!active && <Button size="sm" onClick={enable} disabled={busy}>{busy ? 'Ativando…' : 'Ativar'}</Button>}
    </div>
  );
}
