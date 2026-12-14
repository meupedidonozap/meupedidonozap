export type ConnectedKind = 'admin' | 'equipe' | 'cliente';
export type ConnectedFilter = 'todos' | 'equipe' | 'clientes';

export interface ConnectedUser {
  user_id: string;
  name: string;
  kind: ConnectedKind;
  role: string;
  customer_code: string | null;
  connected_since: string;
  last_activity: string;
  session_count: number;
  user_agent: string | null;
}

// While the app is open the connection is renewed about once an hour, so
// anything renewed inside this window is treated as in use right now.
export const ACTIVE_WINDOW_MS = 70 * 60 * 1000;

export const isActiveNow = (lastActivity: string, now: number) => {
  const at = Date.parse(lastActivity);
  return Number.isFinite(at) && now - at <= ACTIVE_WINDOW_MS;
};

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrador',
  gerente: 'Gerente',
  vendedor: 'Representante',
  televendas: 'Televendas',
  auxiliar: 'Auxiliar',
  garcom: 'Garçom',
  cliente: 'Cliente',
};

export const roleLabel = (role: string) => ROLE_LABELS[role] || 'Equipe';

export const matchesConnectedFilter = (user: Pick<ConnectedUser, 'kind'>, filter: ConnectedFilter) =>
  filter === 'todos' || (filter === 'clientes' ? user.kind === 'cliente' : user.kind !== 'cliente');

export const matchesConnectedSearch = (user: Pick<ConnectedUser, 'name' | 'customer_code'>, term: string) => {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return user.name.toLowerCase().includes(t) || (user.customer_code || '').includes(t);
};

export const deviceLabel = (userAgent: string | null) => {
  const ua = userAgent || '';
  if (!ua) return '—';
  if (/iPad/.test(ua)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return /; wv\)/.test(ua) ? 'Android (aplicativo)' : 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Macintosh|Mac OS X/.test(ua)) return 'Mac';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Outro';
};

export const relativeTime = (iso: string, now: number) => {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '—';
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'há 1 dia' : `há ${days} dias`;
};

// Mirrors the server refusal so the button is only offered where it can work:
// nobody disconnects their own account, and administrators are not listed for it.
export const canDisconnect = (user: Pick<ConnectedUser, 'user_id' | 'kind'>, currentUserId: string | null | undefined) =>
  !!currentUserId && user.user_id !== currentUserId && user.kind !== 'admin';

export type ConnectedSort = 'recentes' | 'antigos';

// Explicit order by last access so the list never depends on the order the server returned:
// 'recentes' leaves the people idle the longest at the end, 'antigos' brings them to the top.
// Ties (and unreadable dates, kept last) fall back to the name so rows do not jump between refreshes.
export const sortByLastActivity = <T extends Pick<ConnectedUser, 'last_activity' | 'name'>>(users: T[], sort: ConnectedSort): T[] => {
  const at = (u: T) => Date.parse(u.last_activity);
  return [...users].sort((a, b) => {
    const ta = at(a), tb = at(b);
    const va = Number.isFinite(ta), vb = Number.isFinite(tb);
    if (va !== vb) return va ? -1 : 1;
    if (va && ta !== tb) return sort === 'recentes' ? tb - ta : ta - tb;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
};
