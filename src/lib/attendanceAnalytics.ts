export const codeKey = (value?: string | null) => (value || '').trim().replace(/^0+(?=\d)/, '');
export const dayKey = (value: string) => value.length === 10 ? value : new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
export function daysBetween(a: string, b: string) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
export function periodBounds(period: string, today: string) {
  const [year, month] = today.split('-').map(Number);
  if (period === 'today') return { from: today, to: today };
  const shift = (days: number) => new Date(Date.parse(today + 'T12:00:00Z') + days * 86400000).toISOString().slice(0, 10);
  if (period === 'yesterday') return { from: shift(-1), to: shift(-1) };
  const weekday = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  if (period === 'week') return { from: shift(-weekday), to: today };
  if (period === 'previous-week') return { from: shift(-weekday - 7), to: shift(-weekday - 1) };
  if (period === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  if (period === 'previous') {
    const last = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
    return { from: last.slice(0, 7) + '-01', to: last };
  }
  return { from: new Date(Date.parse(today + 'T12:00:00Z') - 89 * 86400000).toISOString().slice(0, 10), to: today };
}
export function calendarDays(from: string, to: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return [];
  const size = daysBetween(from, to) + 1;
  return Array.from({ length: Math.max(0, Math.min(size, 3660)) }, (_, i) => new Date(Date.parse(from + 'T12:00:00Z') + i * 86400000).toISOString().slice(0, 10));
}
export const businessDays = (from: string, to: string) => calendarDays(from, to).filter(d => ![0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay())).length;
export const durationLabel = (seconds: number | null | undefined) => seconds == null ? '—' : [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), Math.floor(seconds % 60)].map(x => String(x).padStart(2, '0')).join(':');
export const validPurchase = (status: string) => !['101', 'cancelado', 'cancelada', 'canceled', 'cancelled', 'orcamento'].includes(status.toLowerCase());
export interface AttendanceClient { id: string; name: string; nome_fantasia: string | null; customer_code: string; seller_code: string; city: string; uf: string; data_ultima_compra: string | null; is_active?: boolean; cpf_cnpj?: string; }
export interface AttendanceVisit { id: string; seller_user_id: string; seller_code: string | null; customer_profile_id: string; checked_in_at: string; checked_out_at: string | null; duration_seconds: number | null; checkout_reason: string | null; checkout_notes: string | null; distance_meters_at_checkin: number | null; out_of_range_reason: string | null; }
export interface AttendancePurchase { cliente_codigo: string; data_emissao: string | null; status: string; valor_total_nota_fiscal?: number; customer_profile_id?: string; }
export interface AttendanceGoal { visitsPerDay: number; minutesPerVisit: number; }
export interface AttendanceSettings { staleDays: number; goals: Record<string, AttendanceGoal>; }
export interface AttendanceHistory { history: { customer_profile_id: string; last: string }[]; revenue: { cliente_codigo: string; valor_total_nota_fiscal: number }[]; }
export function validSettings(settings: AttendanceSettings) {
  return Number.isInteger(settings.staleDays) && settings.staleDays >= 1 && settings.staleDays <= 3650 && Object.entries(settings.goals).every(([code, goal]) => /^\d+$/.test(code) && Number.isInteger(goal.visitsPerDay) && goal.visitsPerDay >= 0 && goal.visitsPerDay <= 1000 && Number.isFinite(goal.minutesPerVisit) && goal.minutesPerVisit >= 0 && goal.minutesPerVisit <= 1440);
}
export function attendanceReport(clients: AttendanceClient[], visits: AttendanceVisit[], purchases: AttendancePurchase[], from: string, to: string, seller: string, staleDays: number, summary?: AttendanceHistory) {
  const clientIdentity = (id: string, code: string) => codeKey(code) ? `erp:${codeKey(code)}` : `mpz:${id}`;
  const identities = new Map(clients.map(c => [c.id, clientIdentity(c.id, c.customer_code)]));
  const identityOfVisit = (v: AttendanceVisit) => identities.get(v.customer_profile_id) || `mpz:${v.customer_profile_id}`;
  const matching = visits.filter(v => seller === 'all' || codeKey(v.seller_code) === codeKey(seller));
  const rows = matching.filter(v => dayKey(v.checked_in_at) >= from && dayKey(v.checked_in_at) <= to);
  const history = new Map<string, string>();
  summary?.history.forEach(v => { const key = identities.get(v.customer_profile_id) || `mpz:${v.customer_profile_id}`; if (v.last <= to && v.last > (history.get(key) || '')) history.set(key, v.last); });
  // Last visit is independent of the current portfolio representative; transfers retain history.
  visits.forEach(v => { const day = dayKey(v.checked_in_at); const key = identityOfVisit(v); if (day <= to && day > (history.get(key) || '')) history.set(key, day); });
  const firstVisit = new Map<string, string>();
  rows.forEach(v => { const key = identityOfVisit(v), day = dayKey(v.checked_in_at); if (day < (firstVisit.get(key) || '9999')) firstVisit.set(key, day); });
  const bought = new Set<string>();
  const purchased = new Set<string>();
  const lifetime = new Map<string, number>();
  summary?.revenue.forEach(p => { const key = `erp:${codeKey(p.cliente_codigo)}`; lifetime.set(key, (lifetime.get(key) || 0) + Number(p.valor_total_nota_fiscal)); });
  purchases.filter(p => p.data_emissao && validPurchase(p.status)).forEach(p => {
    const key = p.customer_profile_id ? identities.get(p.customer_profile_id) || `mpz:${p.customer_profile_id}` : `erp:${codeKey(p.cliente_codigo)}`, day = p.data_emissao || '';
    if (!summary && day <= to) lifetime.set(key, (lifetime.get(key) || 0) + Number(p.valor_total_nota_fiscal || 0));
    if (day >= from && day <= to) purchased.add(key);
    if (day >= from && day <= to && day >= (firstVisit.get(key) || '9999')) bought.add(key);
  });
  const seen = new Set<string>();
  const coverage = clients.filter(c => c.is_active !== false && (seller === 'all' || codeKey(c.seller_code) === codeKey(seller))).filter(c => {
    const key = clientIdentity(c.id, c.customer_code); if (seen.has(key)) return false; seen.add(key); return true;
  }).map(c => {
    const key = clientIdentity(c.id, c.customer_code), last = history.get(key) || null;
    const visited = firstVisit.has(key);
    return { ...c, last, days: last ? daysBetween(last, to) : null, visited, bought: bought.has(key), purchased: purchased.has(key), revenue: lifetime.get(key) || 0, stale: !last || daysBetween(last, to) > staleDays };
  });
  const closed = rows.filter(v => v.checked_out_at && v.duration_seconds != null);
  const averageSeconds = closed.length ? closed.reduce((sum, v) => sum + Number(v.duration_seconds), 0) / closed.length : 0;
  const byDay = new Map<string, { visits: number; seconds: number; closed: number }>();
  for (const v of rows) {
    const key = dayKey(v.checked_in_at), item = byDay.get(key) || { visits: 0, seconds: 0, closed: 0 };
    item.visits++;
    if (v.checked_out_at && v.duration_seconds != null) { item.seconds += Number(v.duration_seconds); item.closed++; }
    byDay.set(key, item);
  }
  const daily = calendarDays(from, to).map(day => { const item = byDay.get(day); return { day, visits: item?.visits || 0, minutes: item?.closed ? item.seconds / item.closed / 60 : 0 }; });
  const reasons = new Map<string, number>();
  rows.forEach(v => { const key = v.checkout_reason || (v.checked_out_at ? 'Não informado' : 'Em andamento'); reasons.set(key, (reasons.get(key) || 0) + 1); });
  const regions = new Map<string, { city: string; clients: number; visited: number }>();
  coverage.forEach(c => { const city = `${c.city || 'Não informada'}/${c.uf || '—'}`, item = regions.get(city) || { city, clients: 0, visited: 0 }; item.clients++; if (c.visited) item.visited++; regions.set(city, item); });
  return { rows, coverage, daily, reasons: [...reasons].map(([reason, count]) => ({ reason, count })), regions: [...regions.values()], averageSeconds, visited: firstVisit.size, bought: bought.size, withoutPurchase: firstVisit.size - bought.size, workdays: businessDays(from, to) };
}
/** Faixas horárias (horário de Brasília) em que as visitas começaram. */
export const HOUR_BANDS = ['Antes das 08h', '08h–10h', '10h–12h', '12h–14h', '14h–16h', '16h–18h', 'Após 18h'];
export function hourBand(iso: string) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)));
  if (h < 8) return HOUR_BANDS[0];
  if (h >= 18) return HOUR_BANDS[6];
  return HOUR_BANDS[1 + Math.floor((h - 8) / 2)];
}
export function visitsByHour(visits: { checked_in_at: string }[]) {
  const counts = new Map(HOUR_BANDS.map(b => [b, 0]));
  visits.forEach(v => { const b = hourBand(v.checked_in_at); counts.set(b, (counts.get(b) || 0) + 1); });
  return HOUR_BANDS.map(band => ({ band, visits: counts.get(band) || 0 }));
}
/** Agrupa a série diária em dia, semana (início na segunda) ou mês. */
export function groupVisits(daily: { day: string; visits: number }[], by: 'day' | 'week' | 'month') {
  if (by === 'day') return daily.map(d => ({ label: d.day, visits: d.visits }));
  const map = new Map<string, number>();
  daily.forEach(d => {
    let key = d.day.slice(0, 7);
    if (by === 'week') { const t = Date.parse(d.day + 'T12:00:00Z'), dow = (new Date(t).getUTCDay() + 6) % 7; key = new Date(t - dow * 86400000).toISOString().slice(0, 10); }
    map.set(key, (map.get(key) || 0) + d.visits);
  });
  return [...map].map(([label, visits]) => ({ label: by === 'week' ? `Sem. ${label}` : label, visits }));
}
export type OrderOrigin = 'Vendedor' | 'Cliente' | 'Televendas';
/** Origem do pedido pelo papel de quem o criou. */
export function orderOrigin(order: { origem?: string | null; customer?: { createdByRole?: string; isTelevendas?: boolean } | null }): OrderOrigin {
  const role = order.customer?.createdByRole;
  if (role === 'televendas' || (!role && order.customer?.isTelevendas)) return 'Televendas';
  if (role === 'cliente' || (!role && order.origem === 'web')) return 'Cliente';
  return 'Vendedor';
}
/** Mantém só os dados dos códigos de vendedor permitidos (undefined = todos). */
export function inScope(code: string | null | undefined, scope?: string[]) {
  return !scope || scope.map(codeKey).includes(codeKey(code));
}
