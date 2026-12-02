import { describe, expect, it } from 'vitest';
import { prospectEditForm } from './prospectEdit';

const row = {
  name: 'Loreni Salão', whatsapp: '48991041515', cpf_cnpj: '', ie: null, cep: '88100000', uf: 'sc', city: 'São José',
  neighborhood: 'Centro', address: 'Rua A', number: '10', complement: null, price_table: 4, seller_code: '335',
};

describe('edição de cadastro pelo vendedor', () => {
  it('prospect (sem código ERP) pode ser editado, com os dados atuais preenchidos', () => {
    const form = prospectEditForm({ ...row, customer_code: '' }, 4);
    expect(form).not.toBeNull();
    expect(form).toMatchObject({ name: 'LORENI SALÃO', cpfCnpj: '', uf: 'SC', city: 'São José', number: '10', priceTable: '4', sellerCode: '335' });
    expect(form!.whatsapp.replace(/\D/g, '')).toBe('48991041515');
    expect(form!.cep.replace(/\D/g, '')).toBe('88100000');
  });
  it('cliente com código do ERP não pode ser editado pelo vendedor', () => {
    expect(prospectEditForm({ ...row, customer_code: '99150' }, 4)).toBeNull();
    expect(prospectEditForm(null, 4)).toBeNull();
  });
});
