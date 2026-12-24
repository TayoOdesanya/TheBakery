'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { request } from '@/lib/client';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { useHydrated } from '@/hooks/use-hydrated';
export function LocalMfa() {
  const hydrated = useHydrated();
  const router = useRouter();
  const [code, setCode] = useState(''),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function send() {
    setBusy(true);
    try {
      await request('/api/auth', { action: 'mfa_send' });
      setSent(true);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    setBusy(true);
    try {
      await request('/api/auth', { action: 'mfa_verify', code });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell max-w-lg py-14">
      <Card>
        <p className="eyebrow">Local test authentication</p>
        <h1 className="page-heading text-4xl mt-3">Test the staff check.</h1>
        <p className="notice my-5">
          This second-code simulation tests staff permissions. It is not real MFA and is disabled in
          production. Supabase authenticator MFA remains the production path.
        </p>
        {!sent ? (
          <Button onClick={() => void send()} disabled={busy || !hydrated}>
            Generate staff test code
          </Button>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <p className="text-sm">
              <Link className="underline" href="/dev/inbox" target="_blank">
                Open the local inbox
              </Link>{' '}
              and enter the staff verification code.
            </p>
            <label className="form-label">
              Staff test code
              <Input
                required
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            <Button type="submit" disabled={busy}>
              Verify staff test code
            </Button>
          </form>
        )}
        {error && (
          <p role="alert" className="error-box mt-4">
            {error}
          </p>
        )}
      </Card>
    </div>
  );
}
