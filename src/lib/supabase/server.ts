import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/**
 * Supabase client for Server Components, Server Actions, and Route
 * Handlers. It binds to the Next.js cookie store so RLS policies that
 * use `auth.uid()` see the authenticated user.
 *
 * In Server Components the cookie store is read-only, so cookie set
 * attempts are wrapped in try/catch — middleware is responsible for
 * actually rotating the auth cookies.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Called from a Server Component — middleware will handle
            // refreshing the session, so this is safe to swallow.
          }
        },
      },
    }
  );
}
