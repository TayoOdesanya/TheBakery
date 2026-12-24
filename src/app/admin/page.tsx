import { identity } from '@/lib/server/auth';
import { isConfigured } from '@/lib/supabase/config';
import { Admin } from '@/components/admin';
import { Mfa } from '@/components/mfa';
import { LocalMfa } from '@/components/local-mfa';
import { localMode } from '@/lib/local/config';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
export const dynamic = 'force-dynamic';
export default async function Page() {
  if (!isConfigured())
    return (
      <div className="shell py-14">
        <h1 className="page-heading">The bakery, behind the scenes.</h1>
        <p className="notice mt-6">
          Run npm run local:setup and restart the development server to use the staff portal. No
          containers or cloud resources are required.
        </p>
      </div>
    );
  const actor = await identity();
  if (!actor?.staff?.active)
    return (
      <div className="shell py-14 max-w-lg">
        <Card>
          <h1 className="page-heading text-4xl">Staff sign in</h1>
          <p className="mb-6">
            This area is for authorised bakery staff. Sign in with your approved staff email, then
            complete MFA.
          </p>
          <Button asChild>
            <Link href="/login">Sign in</Link>
          </Button>
        </Card>
      </div>
    );
  if (actor.aal !== 'aal2') return localMode() ? <LocalMfa /> : <Mfa />;
  return <Admin />;
}
