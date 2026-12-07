import { supabase } from '@/integrations/supabase/client';
import { customerSearchFilter, type OrderSearch } from '@/lib/orderSearch';

/** Códigos dos clientes (dentro do que o usuário pode ver) que batem com o termo; null quando o termo não procura cliente. */
export async function fetchOrderSearchCodes(storeId: string, p: OrderSearch): Promise<string[] | null> {
  const filter = customerSearchFilter(p);
  if (!filter) return null;
  const { data, error } = await supabase.from('customer_profiles').select('customer_code')
    .eq('store_id', storeId).not('customer_code', 'is', null).or(filter).limit(p.phone ? 200 : 500);
  if (error) throw error;
  return [...new Set((data || []).map((d) => String(d.customer_code || '').trim()).filter(Boolean))];
}
