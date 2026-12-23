export function formatAccountNumber(accountNumber: string | null): string {
  if (!accountNumber) return 'Pending';
  return accountNumber.replace(/(\d{4})(?=\d)/g, '$1 ');
}
