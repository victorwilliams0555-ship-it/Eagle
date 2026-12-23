import { supabase } from '@/lib/supabase';

interface RefreshResponse {
  prices?: number;
  currencies?: number;
  error?: string;
}

export async function refreshMarketRates(): Promise<void> {
  const { data, error } = await supabase.functions.invoke<RefreshResponse>('market-rates', { body: {} });
  if (error) throw new Error('Live rates could not be refreshed. Please try again.');
  if (!data || data.error) throw new Error(data?.error ?? 'Live rates could not be refreshed. Please try again.');
}
