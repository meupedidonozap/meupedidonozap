import { isProspect } from './customerClassification';
import { formatCPFCNPJ, formatPhone, formatCEP } from './formatters';

export interface ProspectForm {
  name: string; whatsapp: string; cpfCnpj: string; ie: string; cep: string; uf: string; city: string;
  neighborhood: string; address: string; number: string; complement: string; priceTable: string; sellerCode: string;
}

const text = (value: unknown) => String(value ?? '').trim();

/**
 * Vendedor só edita PROSPECT (cadastro sem código ERP). Com código, o cadastro pertence ao ERP
 * e a função devolve null. Recebe a linha do banco (snake_case).
 */
export function prospectEditForm(row: Record<string, unknown> | null | undefined, defaultPriceTable: number): ProspectForm | null {
  if (!row || !isProspect(row.customer_code as string | null)) return null;
  return {
    name: text(row.name).toUpperCase(),
    whatsapp: formatPhone(text(row.whatsapp)),
    cpfCnpj: text(row.cpf_cnpj) ? formatCPFCNPJ(text(row.cpf_cnpj)) : '',
    ie: text(row.ie),
    cep: text(row.cep) ? formatCEP(text(row.cep)) : '',
    uf: text(row.uf).toUpperCase(),
    city: text(row.city),
    neighborhood: text(row.neighborhood),
    address: text(row.address),
    number: text(row.number),
    complement: text(row.complement),
    priceTable: String(row.price_table ?? defaultPriceTable),
    sellerCode: text(row.seller_code),
  };
}
