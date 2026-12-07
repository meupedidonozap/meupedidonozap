import { normalizePriceTable } from '@/lib/pricing';
import { getVerifiedUser } from '@/lib/authSession';
import { getCustomerRegistrationError } from '@/lib/customerValidation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useDicoloreQuery as useQuery } from './useDicoloreQuery';
import { supabase } from '@/integrations/supabase/client';
import type { CustomerProfile } from './useCustomerProfile';

function mapProfile(row: any): CustomerProfile & { isActive: boolean; approvalStatus: string; customerCode: string; rawPriceTable: number | null } {
  return {
    id: row.id,
    noDiscount: row.no_discount === true,
    userId: row.user_id,
    storeId: row.store_id,
    name: row.name,
    cpfCnpj: row.cpf_cnpj,
    whatsapp: row.whatsapp,
    cep: row.cep,
    uf: row.uf,
    city: row.city,
    neighborhood: row.neighborhood,
    address: row.address,
    number: row.number,
    complement: row.complement || undefined,
    sellerCode: row.seller_code || '',
    isActive: row.is_active ?? true,
    approvalStatus: (row.approval_status || 'approved') as string,
    customerCode: row.customer_code || '',
    transportadora: row.transportadora || '',
    transportadoraRedespacho: row.transportadora_redespacho || '',
    ie: row.ie || '',
    nomeFantasia: row.nome_fantasia || '',
    fisicaJuridica: row.fisica_juridica || '',
    paymentFormaCodigo: row.forma_pagamento_codigo || '',
    paymentCondicaoCodigo: row.condicao_pagamento_codigo || '',
    priceTable: normalizePriceTable(row.price_table),
    rawPriceTable: row.price_table ?? null,
    raw: row,
  } as any;
}

// Lista leve: lojas com milhares de clientes (DiColore) travavam ao baixar todas as colunas.
const LIST_COLUMNS = 'id,user_id,store_id,name,cpf_cnpj,whatsapp,cep,uf,city,neighborhood,address,number,complement,seller_code,is_active,approval_status,customer_code,transportadora,transportadora_redespacho,ie,price_table,forma_pagamento_codigo,condicao_pagamento_codigo,no_discount,nome_fantasia,fisica_juridica';

/**
 * sellerCodes: carteira filtrada no banco (vendedor não baixa os clientes dos demais).
 * Sem códigos, a lista completa é lida em páginas paralelas.
 */
export function useStoreCustomerProfiles(storeId: string | undefined, enabled = true, sellerCodes: string[] = []) {
  const codes = [...new Set(sellerCodes.map(code => String(code).trim()).filter(Boolean))].sort();
  return useQuery({
    queryKey: ['store-customer-profiles', storeId, codes.join(',')],
    queryFn: async () => {
      const PAGE = 1000;
      const page = (from: number, count = false) => {
        let query = supabase
          .from('customer_profiles')
          .select(LIST_COLUMNS, count ? { count: 'exact' } : undefined)
          .eq('store_id', storeId!);
        if (codes.length) query = query.in('seller_code', codes);
        return query.order('name').order('id').range(from, from + PAGE - 1);
      };
      const first = await page(0, true);
      if (first.error) throw first.error;
      const all: any[] = [...(first.data || [])];
      const total = first.count ?? all.length;
      const starts: number[] = [];
      for (let from = PAGE; from < total; from += PAGE) starts.push(from);
      const rest = await Promise.all(starts.map(from => page(from)));
      for (const result of rest) {
        if (result.error) throw result.error;
        all.push(...(result.data || []));
      }
      return all.map(mapProfile);
    },
    enabled: !!storeId && enabled,
    staleTime: 30_000,
  });
}

export function useCreateCustomerProfileAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      storeId: string;
      name: string;
      whatsapp?: string;
      cep?: string;
      uf?: string;
      city?: string;
      neighborhood?: string;
      address?: string;
      number?: string;
      complement?: string;
      cpfCnpj?: string;
      sellerCode?: string;
      transportadora?: string;
      transportadoraRedespacho?: string;
      ie?: string;
      priceTable?: 1 | 3 | 4 | 8 | 9 | 11;
      customerCode?: string;
      noDiscount?: boolean;
    }) => {
      const { data: auth, error: authError } = await getVerifiedUser();
      if (authError || !auth.user) throw new Error('Faça login novamente.');
      const { data: store, error: storeError } = await supabase.from('stores').select('slug').eq('id', params.storeId).single();
      if (storeError) throw storeError;
      const customerError = getCustomerRegistrationError(params, store.slug);
      if (customerError) throw new Error(customerError);
      const { data, error } = await supabase
        .from('customer_profiles')
        .insert({
          store_id: params.storeId,
          name: params.name,
          whatsapp: params.whatsapp || '',
          cep: params.cep || '',
          uf: params.uf || '',
          city: params.city || '',
          neighborhood: params.neighborhood || '',
          address: params.address || '',
          number: params.number || '',
          complement: params.complement || null,
          cpf_cnpj: params.cpfCnpj || '',
          seller_code: params.sellerCode || '',
          transportadora: params.transportadora || null,
          transportadora_redespacho: params.transportadoraRedespacho || null,
          ie: params.ie || null,
          price_table: params.priceTable ?? 4,
          customer_code: params.customerCode?.trim() || '',
          no_discount: params.noDiscount ?? false,
        } as any)
        .select()
        .single();
      if (error) throw error;
      return mapProfile(data);
    },
    onSuccess: (_, params) => {
      qc.invalidateQueries({ queryKey: ['store-customer-profiles', params.storeId] });
    },
  });
}

export function useUpdateCustomerProfileAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      id: string;
      storeId: string;
      name?: string;
      whatsapp?: string;
      cep?: string;
      uf?: string;
      city?: string;
      neighborhood?: string;
      address?: string;
      number?: string;
      complement?: string;
      cpfCnpj?: string;
      sellerCode?: string;
      transportadora?: string;
      transportadoraRedespacho?: string;
      ie?: string;
      priceTable?: 1 | 3 | 4 | 8 | 9 | 11;
      customerCode?: string;
      noDiscount?: boolean;
      /** Grava somente se o cadastro ainda não tiver código do ERP (edição feita pelo vendedor). */
      prospectOnly?: boolean;
    }) => {
      const update: any = {};
      if (params.name !== undefined) update.name = params.name;
      if (params.whatsapp !== undefined) update.whatsapp = params.whatsapp;
      if (params.cep !== undefined) update.cep = params.cep;
      if (params.uf !== undefined) update.uf = params.uf;
      if (params.city !== undefined) update.city = params.city;
      if (params.neighborhood !== undefined) update.neighborhood = params.neighborhood;
      if (params.address !== undefined) update.address = params.address;
      if (params.number !== undefined) update.number = params.number;
      if (params.complement !== undefined) update.complement = params.complement;
      if (params.cpfCnpj !== undefined) update.cpf_cnpj = params.cpfCnpj;
      if (params.sellerCode !== undefined) update.seller_code = params.sellerCode;
      if (params.transportadora !== undefined) update.transportadora = params.transportadora || null;
      if (params.transportadoraRedespacho !== undefined) update.transportadora_redespacho = params.transportadoraRedespacho || null;
      if (params.ie !== undefined) update.ie = params.ie || null;
      if (params.priceTable !== undefined) update.price_table = params.priceTable;
      if (params.customerCode !== undefined) update.customer_code = params.customerCode.trim();
      if (params.noDiscount !== undefined) update.no_discount = params.noDiscount;
      const { data: auth, error: authError } = await getVerifiedUser();
      if (authError || !auth.user) throw new Error('Faça login novamente.');

      let write = supabase
        .from('customer_profiles')
        .update(update)
        .eq('id', params.id).eq('store_id', params.storeId);
      if (params.prospectOnly) write = write.or('customer_code.is.null,customer_code.eq.');
      const { data, error } = await write.select().maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(params.prospectOnly
        ? 'Este cadastro já recebeu código do ERP e não pode mais ser alterado aqui.'
        : 'Não foi possível salvar o cadastro.');
    },
    onSuccess: (_, params) => {
      qc.invalidateQueries({ queryKey: ['store-customer-profiles', params.storeId] });
      qc.invalidateQueries({ queryKey: ['checkin-customers', params.storeId] });
      qc.invalidateQueries({ queryKey: ['customer-file', params.storeId, params.id] });
      qc.invalidateQueries({ queryKey: ['customer-profile'] });
      qc.invalidateQueries({ queryKey: ['selected-customer-profile'] });
    },
  });
}

export function useToggleCustomerActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, isActive, storeId }: { id: string; isActive: boolean; storeId: string }) => {
      const { error } = await supabase
        .from('customer_profiles')
        .update({ is_active: isActive } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, params) => {
      qc.invalidateQueries({ queryKey: ['store-customer-profiles', params.storeId] });
    },
  });
}

export function useDeleteCustomerProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, storeId }: { id: string; storeId: string }) => {
      const { error } = await supabase
        .from('customer_profiles')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, params) => {
      qc.invalidateQueries({ queryKey: ['store-customer-profiles', params.storeId] });
    },
  });
}

export async function checkCustomerHasOrders(customerName: string, storeId: string, userId?: string): Promise<boolean> {
  // Check orders
  const orderQuery = supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('store_id', storeId);

  if (userId) {
    // If customer has a user_id, check by user_id
    const { count: c1 } = await orderQuery.eq('user_id', userId);
    if (c1 && c1 > 0) return true;
  }

  // Also check by customer name in JSONB
  const { count: c2 } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('store_id', storeId)
    .filter('customer->>name', 'eq', customerName);
  if (c2 && c2 > 0) return true;

  // Check service_orders
  if (userId) {
    const { count: c3 } = await supabase
      .from('service_orders')
      .select('id', { count: 'exact', head: true })
      .eq('store_id', storeId)
      .eq('user_id', userId);
    if (c3 && c3 > 0) return true;
  }

  const { count: c4 } = await supabase
    .from('service_orders')
    .select('id', { count: 'exact', head: true })
    .eq('store_id', storeId)
    .filter('customer->>name', 'eq', customerName);
  if (c4 && c4 > 0) return true;

  return false;
}
