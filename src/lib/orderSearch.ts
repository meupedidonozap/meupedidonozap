/** Pesquisa de pedidos (Vendas): razão social, nome fantasia, cidade, números do pedido e parte do telefone. */

export type OrderSearch = {
  /** Texto digitado, sem caracteres que quebram o filtro remoto */
  text: string;
  lower: string;
  /** Só números/pontuação de telefone foram digitados */
  numeric: boolean;
  /** Termo usado nos campos de número (pedido, NF, OF, código): só dígitos quando numérico */
  term: string;
  /** Dígitos para procurar no telefone do cliente (4 ou mais); vazio quando não se aplica */
  phone: string;
};

export const PHONE_SEARCH_MIN_DIGITS = 4;
export const cleanSearch = (s: string) => String(s || '').replace(/[%*(),[\]"\\]/g, '').trim();
const digitsOf = (v: unknown) => String(v ?? '').replace(/\D/g, '');

export function parseOrderSearch(raw: string): OrderSearch {
  const text = cleanSearch(raw);
  const digits = digitsOf(text);
  const numeric = !!digits && /^[\d\s.+-]+$/.test(text);
  return {
    text,
    lower: text.toLowerCase(),
    numeric,
    term: numeric ? digits : text,
    phone: numeric && digits.length >= PHONE_SEARCH_MIN_DIGITS ? digits : '',
  };
}

/** Filtro (PostgREST or) para achar os clientes do termo; null quando o termo não procura cliente. */
export function customerSearchFilter(p: OrderSearch): string | null {
  if (p.phone) return `whatsapp.ilike.%${p.phone}%,telefone_geral_2.ilike.%${p.phone}%`;
  if (!p.numeric && p.text.length >= 3) return `name.ilike.%${p.text}%,nome_fantasia.ilike.%${p.text}%,city.ilike.%${p.text}%`;
  return null;
}

/** Confere uma linha já carregada: textos/números em `fields`, telefones em `phones`. */
export function matchesOrderSearch(p: OrderSearch, fields: unknown[], phones: unknown[] = []): boolean {
  if (!p.text) return true;
  const has = (needle: string) => fields.some((v) => String(v ?? '').toLowerCase().includes(needle));
  if (has(p.lower)) return true;
  if (p.numeric && p.term !== p.text && has(p.term)) return true;
  return !!p.phone && phones.some((v) => digitsOf(v).includes(p.phone));
}
