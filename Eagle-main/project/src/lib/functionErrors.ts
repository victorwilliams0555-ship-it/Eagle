import { FunctionsHttpError } from '@supabase/supabase-js';

export async function readFunctionError(error: unknown, fallback: string): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      return fallback;
    }
  }
  return fallback;
}
