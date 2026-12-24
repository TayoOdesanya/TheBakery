'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
export function Mfa() {
  const router = useRouter();
  const [factor, setFactor] = useState(''),
    [qr, setQr] = useState(''),
    [code, setCode] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    browserClient()
      .auth.mfa.listFactors()
      .then(({ data, error }) => {
        if (error) setError(error.message);
        if (data?.totp[0]) setFactor(data.totp[0].id);
      });
  }, []);
  async function enroll() {
    setBusy(true);
    setError('');
    try {
      const client = browserClient();
      const { data: list } = await client.auth.mfa.listFactors();
      for (const f of list?.all || [])
        if (f.status === 'unverified') await client.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Bakery staff authenticator',
      });
      if (error) throw error;
      setFactor(data.id);
      setQr(data.totp.qr_code);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error } = await browserClient().auth.mfa.challengeAndVerify({
        factorId: factor,
        code,
      });
      if (error) throw error;
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell max-w-lg py-16">
      <Card>
        <ShieldCheck size={30} className="mb-4" />
        <h1 className="page-heading text-4xl">One more check.</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Staff accounts require an authenticator app. Keep your recovery arrangements with the
          bakery owner; MFA cannot be bypassed here.
        </p>
        {!factor ? (
          <Button disabled={busy} onClick={() => void enroll()}>
            Set up authenticator
          </Button>
        ) : (
          <form className="space-y-4" onSubmit={verify}>
            {qr && (
              <>
                <img
                  src={
                    qr.startsWith('data:')
                      ? qr
                      : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}`
                  }
                  alt="Scan this QR code in your authenticator app"
                  className="w-52 mx-auto"
                />
                <p className="text-xs">
                  Scan with an authenticator app, then enter its current code.
                </p>
              </>
            )}
            <label className="form-label">
              Authenticator code
              <Input
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            <Button disabled={busy} type="submit">
              {busy ? 'Checking…' : 'Verify & open staff portal'}
            </Button>
          </form>
        )}
        {error && (
          <p className="error-box mt-4" role="alert">
            {error}
          </p>
        )}
      </Card>
    </div>
  );
}
