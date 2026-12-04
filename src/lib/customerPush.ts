import { supabase } from '@/integrations/supabase/client';
import { pushSupported, VAPID_PUBLIC_KEY } from '@/hooks/usePushNotifications';
import { isAndroidApp } from '@/lib/nativeAndroid';

/** Situação das notificações do cliente neste aparelho. */
export type CustomerPushState = 'active' | 'inactive' | 'blocked' | 'unsupported';

function toUint8(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Ativo só quando o aparelho está inscrito e a inscrição pertence à conta que está logada. */
export async function customerPushState(): Promise<CustomerPushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'inactive';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return 'inactive';
  const { data } = await supabase.from('push_subscriptions').select('is_active, kind').eq('endpoint', sub.endpoint).maybeSingle();
  return data && (data as any).is_active && (data as any).kind === 'customer' ? 'active' : 'inactive';
}

/** Pede a permissão ao aparelho e grava a inscrição do cliente. Deve ser chamado a partir de um toque. */
export async function enableCustomerPush(storeId: string): Promise<void> {
  if (!pushSupported()) throw new Error(unsupportedHelp());
  if (window.top !== window.self) throw new Error('Abra a loja em uma aba própria (ou pelo ícone instalado) para ativar.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(BLOCKED_HELP);
  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toUint8(VAPID_PUBLIC_KEY) }));
  const keys = (sub.toJSON().keys || {}) as any;
  const { error } = await supabase.rpc('upsert_customer_push_subscription' as any, {
    p_store_id: storeId, p_endpoint: sub.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_user_agent: navigator.userAgent,
  });
  if (error) throw new Error('Não foi possível ativar os avisos neste aparelho.');
}

export const BLOCKED_HELP = 'As notificações estão bloqueadas neste aparelho. Toque no cadeado ao lado do endereço da loja, abra "Permissões" e libere "Notificações"; depois toque em Ativar de novo.';

/** Por que este aparelho não consegue receber avisos e o que o cliente pode fazer. */
export function unsupportedHelp(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '', androidApp = isAndroidApp()): string {
  if (androidApp) return 'O aplicativo instalado pelo APK ainda não recebe notificações. Abra a loja pelo navegador Chrome do celular, entre com seu usuário e ative por lá.';
  if (/iphone|ipad|ipod/i.test(ua)) return 'No iPhone, toque em Compartilhar, escolha "Adicionar à Tela de Início" e abra a loja por esse ícone. Depois toque no sino para ativar.';
  return 'Este navegador não recebe notificações. Abra a loja pelo Chrome para ativar.';
}

/** O pedido automático aparece uma única vez por conta em cada aparelho, e só quando dá para ativar. */
export function shouldAutoAsk(state: CustomerPushState | undefined, alreadyAsked: boolean): boolean {
  return state === 'inactive' && !alreadyAsked;
}

const askedKey = (storeId: string, userId: string) => `push_asked_${storeId}_${userId}`;
export function wasPushAsked(storeId: string, userId: string): boolean {
  try { return !!localStorage.getItem(askedKey(storeId, userId)); } catch { return true; }
}
export function markPushAsked(storeId: string, userId: string) {
  try { localStorage.setItem(askedKey(storeId, userId), new Date().toISOString()); } catch { /* armazenamento indisponível */ }
}
