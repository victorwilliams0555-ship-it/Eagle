import type { Transaction } from '@/types/bank';

export const CREDIT_KINDS: Transaction['kind'][] = ['deposit', 'transfer_in', 'admin_credit'];

export const KIND_LABELS: Record<Transaction['kind'], string> = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  transfer_in: 'Received',
  transfer_out: 'Sent',
  admin_credit: 'Bank credit',
  admin_debit: 'Bank debit',
};
