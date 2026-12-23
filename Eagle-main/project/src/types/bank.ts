export type AccountType = 'checking' | 'savings' | 'business' | 'premium';
export type ProfileStatus = 'pending' | 'active' | 'rejected' | 'suspended' | 'blocked';
export type ApplicationStatus = 'pending' | 'approved' | 'rejected';
export type LoanType = 'personal' | 'home' | 'auto' | 'business' | 'education';
export type CardTier = 'classic' | 'gold' | 'platinum' | 'black';
export type CardKind = 'credit' | 'debit';
export type CardNetwork = 'visa' | 'mastercard';
export type CardStyle = 'emerald' | 'midnight' | 'gold' | 'rose' | 'sapphire';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  gender: string;
  date_of_birth: string;
  occupation: string;
  nationality: string;
  address: string;
  city: string;
  state: string;
  phone: string | null;
  account_type: AccountType;
  currency: string;
  id_document_path: string;
  status: ProfileStatus;
  status_reason: string | null;
  avatar_path: string | null;
  card_style: CardStyle;
  is_admin: boolean;
  account_number: string | null;
  balance: number;
  created_at: string;
  approved_at: string | null;
}

export interface Transaction {
  id: string;
  user_id: string;
  kind: 'deposit' | 'withdrawal' | 'transfer_in' | 'transfer_out' | 'admin_credit' | 'admin_debit';
  amount: number;
  currency: string;
  description: string;
  counterparty: string | null;
  balance_after: number;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface LoanApplication {
  id: string;
  user_id: string;
  loan_type: LoanType;
  amount: number;
  currency: string;
  term_months: number;
  purpose: string;
  employment_status: string;
  monthly_income: number;
  status: ApplicationStatus;
  admin_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface CardApplication {
  id: string;
  user_id: string;
  card_kind: CardKind;
  card_tier: CardTier;
  network: CardNetwork;
  cardholder_name: string;
  requested_limit: number;
  monthly_income: number;
  delivery_address: string;
  status: ApplicationStatus;
  admin_note: string | null;
  created_at: string;
  decided_at: string | null;
}
