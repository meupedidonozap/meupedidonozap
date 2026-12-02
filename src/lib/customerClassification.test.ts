import { describe, expect, it } from 'vitest';
import { isProspect } from './customerClassification';

describe('classificação de cadastro DiColore', () => {
  it('cadastro sem código ERP é prospect', () => {
    expect(isProspect('')).toBe(true);
    expect(isProspect('   ')).toBe(true);
    expect(isProspect(null)).toBe(true);
    expect(isProspect(undefined)).toBe(true);
  });
  it('código atribuído pelo ERP transfere o cadastro para clientes', () => {
    expect(isProspect('28917933')).toBe(false);
    expect(isProspect(' 28917933 ')).toBe(false);
  });
});