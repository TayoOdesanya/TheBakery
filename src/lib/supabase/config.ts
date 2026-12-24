import { localMode } from '@/lib/local/config';
export function isConfigured() {
  if (localMode()) return !!process.env.LOCAL_DATABASE_URL;
  return !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    process.env.SUPABASE_SECRET_KEY
  );
}
export function publicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new Error(
      'Database services are not configured. Run npm run local:setup for development without containers.'
    );
  return { url, key };
}
