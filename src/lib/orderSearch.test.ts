import { describe, expect, it } from 'vitest';
import { customerSearchFilter, matchesOrderSearch, parseOrderSearch } from './orderSearch';

describe('pesquisa de pedidos em Vendas', () => {
  it('nome procura razão social, nome fantasia e cidade', () => {
    expect(customerSearchFilter(parseOrderSearch('bela'))).toBe('name.ilike.%bela%,nome_fantasia.ilike.%bela%,city.ilike.%bela%');
    expect(customerSearchFilter(parseOrderSearch('be'))).toBeNull();
  });

  it('acha o pedido pelo nome fantasia do cliente', () => {
    const p = parseOrderSearch('Bela Arte');
    expect(matchesOrderSearch(p, ['MARIA DA SILVA LTDA', 'BELA ARTE COSMETICOS'])).toBe(true);
    expect(matchesOrderSearch(p, ['MARIA DA SILVA LTDA', 'OUTRA LOJA'])).toBe(false);
  });

  it('parte do telefone (4 dígitos ou mais) procura no telefone do cliente', () => {
    const p = parseOrderSearch('9921-0133');
    expect(p.phone).toBe('99210133');
    expect(customerSearchFilter(p)).toBe('whatsapp.ilike.%99210133%,telefone_geral_2.ilike.%99210133%');
    expect(matchesOrderSearch(p, ['723943', '95388'], ['(47) 99210-1332'])).toBe(true);
    expect(matchesOrderSearch(p, ['723943', '95388'], ['47988887777', null])).toBe(false);
  });

  it('menos de 4 dígitos não procura telefone, só números do pedido', () => {
    const p = parseOrderSearch('133');
    expect(p.phone).toBe('');
    expect(customerSearchFilter(p)).toBeNull();
    expect(matchesOrderSearch(p, ['999'], ['47992101332'])).toBe(false);
    expect(matchesOrderSearch(p, ['71335'], [])).toBe(true);
  });

  it('número continua achando pedido, NF e código do cliente', () => {
    const p = parseOrderSearch('723943');
    expect(p.term).toBe('723943');
    expect(matchesOrderSearch(p, ['1166', '723943'], [])).toBe(true);
  });

  it('pesquisa vazia mostra tudo', () => {
    expect(matchesOrderSearch(parseOrderSearch('  '), [], [])).toBe(true);
  });
});
