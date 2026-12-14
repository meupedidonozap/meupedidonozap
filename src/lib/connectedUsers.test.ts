import { describe, expect, it } from 'vitest';
import { canDisconnect, deviceLabel, isActiveNow, matchesConnectedFilter, matchesConnectedSearch, relativeTime, roleLabel, sortByLastActivity } from './connectedUsers';

const now = Date.parse('2026-12-14T11:00:00Z');

describe('lista de conectados', () => {
  it('considera em uso quem renovou a conexão na última hora', () => {
    expect(isActiveNow('2026-12-14T10:56:06Z', now)).toBe(true);
    expect(isActiveNow('2026-12-14T09:58:05Z', now)).toBe(true);
    expect(isActiveNow('2026-12-14T01:02:50Z', now)).toBe(false);
    expect(isActiveNow('', now)).toBe(false);
  });
  it('separa equipe (com administradores) de clientes', () => {
    expect(matchesConnectedFilter({ kind: 'admin' }, 'equipe')).toBe(true);
    expect(matchesConnectedFilter({ kind: 'equipe' }, 'equipe')).toBe(true);
    expect(matchesConnectedFilter({ kind: 'cliente' }, 'equipe')).toBe(false);
    expect(matchesConnectedFilter({ kind: 'cliente' }, 'clientes')).toBe(true);
    expect(matchesConnectedFilter({ kind: 'equipe' }, 'clientes')).toBe(false);
    expect(matchesConnectedFilter({ kind: 'cliente' }, 'todos')).toBe(true);
  });
  it('pesquisa por nome ou código do cliente', () => {
    const user = { name: 'GIOVANI CASTOR BARBOSA', customer_code: '94601' };
    expect(matchesConnectedSearch(user, 'castor')).toBe(true);
    expect(matchesConnectedSearch(user, '946')).toBe(true);
    expect(matchesConnectedSearch(user, 'rita')).toBe(false);
    expect(matchesConnectedSearch({ name: 'Rita Rep', customer_code: null }, '946')).toBe(false);
  });
  it('mostra papel, aparelho e tempo em palavras simples', () => {
    expect(roleLabel('vendedor')).toBe('Representante');
    expect(roleLabel('admin')).toBe('Administrador');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)')).toBe('iPhone');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14; SM-A155M; wv) AppleWebKit/537.36')).toBe('Android (aplicativo)');
    expect(deviceLabel(null)).toBe('—');
    expect(relativeTime('2026-12-14T10:56:06Z', now)).toBe('há 3 min');
    expect(relativeTime('2026-12-14T01:02:50Z', now)).toBe('há 9 h');
    expect(relativeTime('2026-12-12T10:00:00Z', now)).toBe('há 2 dias');
  });
  it('oferece desconectar equipe e clientes, nunca a própria conta nem administradores', () => {
    expect(canDisconnect({ user_id: 'a', kind: 'equipe' }, 'me')).toBe(true);
    expect(canDisconnect({ user_id: 'b', kind: 'cliente' }, 'me')).toBe(true);
    expect(canDisconnect({ user_id: 'me', kind: 'equipe' }, 'me')).toBe(false);
    expect(canDisconnect({ user_id: 'c', kind: 'admin' }, 'me')).toBe(false);
    expect(canDisconnect({ user_id: 'a', kind: 'equipe' }, null)).toBe(false);
  });
  it('ordena pelo último acesso, deixando os mais antigos no final (ou no topo quando invertido)', () => {
    const users = [
      { name: 'Meio', last_activity: '2026-12-10T08:00:00Z' },
      { name: 'Antigo', last_activity: '2026-11-20T08:00:00Z' },
      { name: 'Recente', last_activity: '2026-12-14T10:56:00Z' },
      { name: 'Bruno', last_activity: '2026-12-10T08:00:00Z' },
    ];
    expect(sortByLastActivity(users, 'recentes').map(u => u.name)).toEqual(['Recente', 'Bruno', 'Meio', 'Antigo']);
    expect(sortByLastActivity(users, 'antigos').map(u => u.name)).toEqual(['Antigo', 'Bruno', 'Meio', 'Recente']);
    expect(users[0].name).toBe('Meio');
  });
});
