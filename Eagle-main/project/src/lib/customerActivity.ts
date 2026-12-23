import { useEffect } from 'react';

export interface CustomerRef {
  full_name: string;
  email: string;
  account_number: string | null;
}

const ACTIVITY_REFRESH_MS = 30_000;

export function readCustomerRef(value: unknown): CustomerRef {
  const row: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof row === 'object' && row !== null) {
    const record = row as Record<string, unknown>;
    return {
      full_name: typeof record.full_name === 'string' ? record.full_name : 'Unknown customer',
      email: typeof record.email === 'string' ? record.email : '',
      account_number: typeof record.account_number === 'string' ? record.account_number : null,
    };
  }
  return { full_name: 'Unknown customer', email: '', account_number: null };
}

export function matchesCustomerQuery(customer: CustomerRef, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [customer.full_name, customer.email, customer.account_number ?? ''].some((field) => field.toLowerCase().includes(needle));
}

export function useAutoReload(reload: () => void) {
  useEffect(() => {
    const timer = window.setInterval(reload, ACTIVITY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);
}
