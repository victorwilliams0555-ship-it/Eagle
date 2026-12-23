import type { AccountType, CardKind, CardNetwork, CardStyle, CardTier, LoanType } from '@/types/bank';

export const ACCOUNT_TYPES: { value: AccountType; label: string; blurb: string; perks: string[] }[] = [
  {
    value: 'checking',
    label: 'Everyday Checking',
    blurb: 'Daily spending with no monthly fees and instant card controls.',
    perks: ['No monthly maintenance fee', 'Free global card payments', 'Instant transfers'],
  },
  {
    value: 'savings',
    label: 'High-Yield Savings',
    blurb: 'Grow your money with a competitive variable rate.',
    perks: ['Up to 4.25% annual yield', 'Automatic savings rules', 'Goal tracking'],
  },
  {
    value: 'business',
    label: 'Business Pro',
    blurb: 'Built for merchants, freelancers and growing companies.',
    perks: ['Multi-currency wallets', 'Payroll-ready transfers', 'Dedicated relationship manager'],
  },
  {
    value: 'premium',
    label: 'Private Premium',
    blurb: 'Concierge banking, priority support and premium card privileges.',
    perks: ['Priority 24/7 concierge line', 'Airport lounge access', 'Preferred loan pricing'],
  },
];

export const GENDER_OPTIONS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const EMPLOYMENT_OPTIONS = [
  'Employed full-time',
  'Employed part-time',
  'Self-employed',
  'Business owner',
  'Retired',
  'Student',
  'Unemployed',
];

export const LOAN_OPTIONS: { value: LoanType; label: string; rate: string; maxAmount: number }[] = [
  { value: 'personal', label: 'Personal loan', rate: 'from 8.9% APR', maxAmount: 50000 },
  { value: 'home', label: 'Home loan', rate: 'from 5.9% APR', maxAmount: 1000000 },
  { value: 'auto', label: 'Auto loan', rate: 'from 6.4% APR', maxAmount: 150000 },
  { value: 'business', label: 'Business loan', rate: 'from 7.5% APR', maxAmount: 500000 },
  { value: 'education', label: 'Education loan', rate: 'from 4.9% APR', maxAmount: 200000 },
];

export const CARD_TIER_OPTIONS: {
  value: CardTier;
  label: string;
  limit: string;
  perks: string[];
}[] = [
  { value: 'classic', label: 'Classic', limit: 'Up to $5,000', perks: ['Contactless payments', 'Fraud protection'] },
  { value: 'gold', label: 'Gold', limit: 'Up to $15,000', perks: ['Travel insurance', 'Cashback on dining'] },
  { value: 'platinum', label: 'Platinum', limit: 'Up to $40,000', perks: ['Lounge access', 'Extended warranty'] },
  { value: 'black', label: 'Black', limit: 'Up to $100,000', perks: ['Personal concierge', 'Metal card finish'] },
];

export const CARD_KIND_OPTIONS: { value: CardKind; label: string }[] = [
  { value: 'credit', label: 'Credit card' },
  { value: 'debit', label: 'Debit card' },
];

export const CARD_NETWORK_OPTIONS: { value: CardNetwork; label: string }[] = [
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
];

export const WITHDRAWAL_METHOD_OPTIONS = [
  { value: 'atm', label: 'ATM cash' },
  { value: 'branch', label: 'Branch cash collection' },
  { value: 'external', label: 'Transfer to external bank' },
  { value: 'international', label: 'International wire (any country)' },
];

export const CARD_STYLE_OPTIONS: { value: CardStyle; label: string; surface: string; ink: string }[] = [
  { value: 'emerald', label: 'Emerald', surface: 'bg-gradient-to-br from-emerald-400 via-emerald-700 to-slate-900', ink: 'text-white' },
  { value: 'midnight', label: 'Midnight', surface: 'bg-gradient-to-br from-slate-500 via-slate-800 to-slate-950', ink: 'text-white' },
  { value: 'gold', label: 'Gold', surface: 'bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700', ink: 'text-slate-900' },
  { value: 'rose', label: 'Rose', surface: 'bg-gradient-to-br from-rose-400 via-rose-600 to-rose-900', ink: 'text-white' },
  { value: 'sapphire', label: 'Sapphire', surface: 'bg-gradient-to-br from-sky-400 via-blue-700 to-slate-900', ink: 'text-white' },
];
