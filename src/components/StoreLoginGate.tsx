import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Lock, Clock, LogOut, MessageCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useStoreAdmin } from '@/hooks/useStoreAdmin';
import { Button } from '@/components/ui/button';
import CustomerAuthDialog, { ApprovalNotice } from '@/components/CustomerAuthDialog';
import { buildAttendanceLink } from '@/lib/supportContact';
import { LEGACY_ACCESS_MESSAGE, fetchLegacyCustomerAccount, shouldDisconnectLegacyAccount } from '@/lib/legacyCustomerAccount';
import type { Store } from '@/types';
import StoreAccessFeedback from './StoreAccessFeedback';
import StoreInstallBlock from './StoreInstallBlock';

/** Quando a loja exige login, só libera o catálogo para cliente aprovado, equipe ou admin. */
export function storeRequiresLogin(store?: Store | null) {
  return (store?.settings as any)?.requireLoginToBrowse === true;
}

export default function StoreLoginGate({ store, children }: { store: Store; children: ReactNode }) {
  const required = storeRequiresLogin(store);
  const { user, loading: authLoading, signOut } = useAuth();
  const { hasAccess, isStoreUser, loading: staffLoading, accessError, retryAccess } = useStoreAdmin(required ? store.id : undefined);
  const [open, setOpen] = useState(false);
  const allowSignup = store.settings?.allowCustomerSignup !== false;
  const supportWhatsapp = String((store.settings as any)?.approvalSupportWhatsapp || '');
  const attendanceUrl = buildAttendanceLink(store.slug);

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['gate-profile', user?.id, store.id],
    queryFn: async () => {
      const { data } = await supabase.from('customer_profiles')
        .select('is_active, approval_status, customer_code').eq('user_id', user!.id).eq('store_id', store.id).maybeSingle();
      return data as { is_active: boolean; approval_status: string; customer_code: string } | null;
    },
    enabled: required && !!user,
    refetchInterval: 60_000,
  });

  // DiColore: conta antiga de cliente (e-mail próprio, sem código) sai sozinha; o carrinho fica no aparelho.
  const isStaff = hasAccess || isStoreUser;
  const [legacyNotice, setLegacyNotice] = useState(false);
  const { data: legacyAnswer = null, isLoading: legacyLoading } = useQuery({
    queryKey: ['legacy-customer-account', user?.id],
    queryFn: fetchLegacyCustomerAccount,
    enabled: required && store.slug === 'dicolore' && !!user && !staffLoading && !accessError && !isStaff,
    staleTime: 5 * 60_000,
    retry: false,
    networkMode: 'online',
  });
  const disconnectLegacy = !!user && shouldDisconnectLegacyAccount({ slug: store.slug, isStaff, serverAnswer: legacyAnswer });
  useEffect(() => {
    if (!disconnectLegacy) return;
    setLegacyNotice(true);
    setOpen(true);
    void signOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disconnectLegacy]);

  if (!required) return <>{children}</>;
  if (store.slug === 'dicolore' && accessError) return <StoreAccessFeedback error={accessError} retry={retryAccess} />;
  if (authLoading || (user && (staffLoading || profileLoading || legacyLoading || disconnectLegacy))) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }
  if (user && (hasAccess || isStoreUser)) return <>{children}</>;
  // DiColore: cliente sem código ERP fica pendente e não entra.
  const missingErpCode = store.slug === 'dicolore' && !!profile && !/^\d+$/.test(String(profile.customer_code || '').trim());
  if (user && profile && profile.is_active && profile.approval_status !== 'pending' && !missingErpCode) return <>{children}</>;

  const pending = !!user && !!profile && (profile.approval_status === 'pending' || !profile.is_active || missingErpCode);
  const needsProfile = !!user && !profile;

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md rounded-xl border bg-card p-8 text-center shadow-sm">
        {store.logo && <img src={store.logo} alt={store.name} className="mx-auto mb-4 h-20 object-contain" />}
        <h1 className="text-xl font-bold">{store.name}</h1>
        {pending ? (
          <>
            <Clock className="mx-auto my-4 h-10 w-10 text-primary" />
            <ApprovalNotice kind="pending" supportWhatsapp={supportWhatsapp} />
            {attendanceUrl && (
              <Button asChild variant="outline" className="mt-6 w-full border-primary/40 text-primary hover:bg-primary/5">
                <a href={attendanceUrl} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" />Fale com nosso atendimento</a>
              </Button>
            )}
            <Button variant="outline" className="mt-2 w-full" onClick={() => signOut()}><LogOut className="mr-2 h-4 w-4" />Sair</Button>
          </>
        ) : (
          <>
            <Lock className="mx-auto my-4 h-10 w-10 text-primary" />
            {legacyNotice && !user && (
              <p role="status" className="mb-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm font-medium text-foreground">{LEGACY_ACCESS_MESSAGE}</p>
            )}
            <p className="text-sm text-muted-foreground">
              {needsProfile ? 'Complete seu cadastro para enviar à aprovação.' : 'Acesso exclusivo para clientes. Faça login ou cadastre-se para solicitar acesso.'}
            </p>
            <Button className="mt-6 w-full" onClick={() => setOpen(true)}>
              {needsProfile ? 'Completar cadastro' : allowSignup ? 'Fazer login ou Cadastre-se' : 'Fazer login'}
            </Button>
            {attendanceUrl && (
              <Button asChild variant="outline" className="mt-2 w-full border-primary/40 text-primary hover:bg-primary/5">
                <a href={attendanceUrl} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" />Fale com nosso atendimento</a>
              </Button>
            )}
            {needsProfile && <Button variant="ghost" className="mt-2 w-full" onClick={() => signOut()}>Sair</Button>}
          </>
        )}
        <StoreInstallBlock store={store} />
      </div>
      <CustomerAuthDialog open={open} onOpenChange={setOpen} storeId={store.id} storeSlug={store.slug}
        allowSignup={allowSignup} requireApproval startAtProfile={needsProfile} supportWhatsapp={supportWhatsapp}
        accessNotice={legacyNotice && !user ? LEGACY_ACCESS_MESSAGE : undefined} />
    </div>
  );
}
