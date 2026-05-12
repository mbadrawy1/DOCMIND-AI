import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase client for use in Client Components. Reads the session from
 * cookies that the server-side helpers (and middleware) keep fresh.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
