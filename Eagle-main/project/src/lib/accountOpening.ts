import type { AccountType } from '@/types/bank';

export interface OpeningValues {
  accountType: AccountType;
  currency: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  nationality: string;
  occupation: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  email: string;
  password: string;
  confirmPassword: string;
  idFile: File | null;
  acceptTerms: boolean;
}

export type OpeningErrors = Partial<Record<keyof OpeningValues, string>>;

export const OPENING_STEP_TITLES = ['Choose your account', 'Personal details', 'Sign-in and identity'] as const;

export const MAX_ID_BYTES = 10 * 1024 * 1024;

export const ID_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function emptyOpeningValues(defaultCurrency: string): OpeningValues {
  return {
    accountType: 'checking',
    currency: defaultCurrency,
    fullName: '',
    dateOfBirth: '',
    gender: '',
    nationality: '',
    occupation: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    email: '',
    password: '',
    confirmPassword: '',
    idFile: null,
    acceptTerms: false,
  };
}

function isAtLeastAge(dateOfBirth: string, years: number): boolean {
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return false;
  const threshold = new Date();
  threshold.setFullYear(threshold.getFullYear() - years);
  return birth <= threshold;
}

export function validateOpeningStep(values: OpeningValues, stepIndex: number): OpeningErrors {
  const errors: OpeningErrors = {};
  const required = (key: keyof OpeningValues, message: string) => {
    const value = values[key];
    if (typeof value === 'string' && value.trim() === '') errors[key] = message;
  };

  if (stepIndex === 0) {
    if (!values.currency) errors.currency = 'Choose the currency for your account';
  }

  if (stepIndex === 1) {
    required('fullName', 'Enter your full legal name');
    required('dateOfBirth', 'Enter your date of birth');
    if (values.dateOfBirth && !isAtLeastAge(values.dateOfBirth, 18)) {
      errors.dateOfBirth = 'You must be at least 18 years old to open an account';
    }
    required('gender', 'Select your gender');
    required('nationality', 'Select your nationality');
    required('occupation', 'Enter your occupation');
    required('address', 'Enter your street address');
    required('city', 'Enter your city');
    required('state', 'Enter your state or province');
  }

  if (stepIndex === 2) {
    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = 'Enter a valid email address';
    if (values.password.length < 8) errors.password = 'Use at least 8 characters';
    if (values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords do not match';
    if (!values.idFile) {
      errors.idFile = 'Upload a passport or government ID photo';
    } else if (!ID_MIME_EXTENSIONS[values.idFile.type]) {
      errors.idFile = 'Upload a JPG, PNG, WEBP or PDF file';
    } else if (values.idFile.size > MAX_ID_BYTES) {
      errors.idFile = 'The file must be 10 MB or smaller';
    }
    if (!values.acceptTerms) errors.acceptTerms = 'You must accept the terms to continue';
  }

  return errors;
}

export function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('already registered') || lower.includes('already been registered') || lower.includes('already exists')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('password')) return 'Choose a stronger password (at least 8 characters).';
  if (lower.includes('rate limit') || lower.includes('too many')) return 'Too many attempts. Please wait a moment and try again.';
  return 'We could not create your login. Please check your details and try again.';
}
