import { describe, expect, it } from 'vitest';
import { shouldAutoAsk, unsupportedHelp } from './customerPush';

describe('notificações do cliente', () => {
  it('pede para ativar ao entrar só quando ainda não ativou e ainda não foi perguntado', () => {
    expect(shouldAutoAsk('inactive', false)).toBe(true);
    expect(shouldAutoAsk('inactive', true)).toBe(false);
    expect(shouldAutoAsk('active', false)).toBe(false);
    expect(shouldAutoAsk('blocked', false)).toBe(false);
    expect(shouldAutoAsk('unsupported', false)).toBe(false);
    expect(shouldAutoAsk(undefined, false)).toBe(false);
  });

  it('explica o caminho certo para cada aparelho que não recebe avisos', () => {
    expect(unsupportedHelp('Android', true)).toContain('Chrome');
    expect(unsupportedHelp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', false)).toContain('Tela de Início');
    expect(unsupportedHelp('Mozilla/5.0 (Windows NT 10.0)', false)).toContain('Chrome');
  });
});
