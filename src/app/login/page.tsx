'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import { request } from '@/lib/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { useHydrated } from '@/hooks/use-hydrated';
export default function Login() {
  const hydrated = useHydrated();
  const router = useRouter();
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [stage, setStage] = useState<'email' | 'code'>('email'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  async function send() {
    setBusy(true);
    setError('');
    try {
      const data = await request<{ message: string }>('/api/auth', { action: 'send', email });
      setMessage(data.message);
      setStage('code');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    setBusy(true);
    setError('');
    try {
      const data = await request<{ staff: boolean }>('/api/auth', {
        action: 'verify',
        email,
        code,
      });
      router.push(data.staff ? '/admin' : '/checkout');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell py-14 sm:py-20 max-w-lg">
      <Card className="p-7 sm:p-10">
        <div className="size-12 rounded-full bg-secondary flex items-center justify-center mb-6">
          <Mail size={22} />
        </div>
        <p className="eyebrow mb-3">Welcome to the bakery</p>
        <h1 className="page-heading text-4xl">
          A code. A few clicks.
          <br />
          Something delicious.
        </h1>
        <p className="text-sm text-muted-foreground mt-4 mb-7">
          Sign in with your approved email. We’ll send a six-digit code, so there’s no password to
          remember.
        </p>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void (stage === 'email' ? send() : verify());
          }}
        >
          <label className="form-label">
            Email address
            <Input
              autoComplete="email"
              type="email"
              required
              value={email}
              disabled={stage === 'code'}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {stage === 'code' && (
            <label className="form-label">
              Verification code
              <Input
                autoFocus
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="text-2xl tracking-[.5em]"
              />
            </label>
          )}
          {error && (
            <p role="alert" className="error-box">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="notice">
              {message}
            </p>
          )}
          <Button type="submit" disabled={busy || !hydrated} className="w-full">
            {busy ? 'One moment…' : stage === 'email' ? 'Send my code' : 'Verify & continue'}
            <ArrowRight size={16} />
          </Button>
        </form>
        {stage === 'code' && (
          <div className="flex justify-between mt-4">
            <button
              className="text-xs underline"
              onClick={() => {
                setStage('email');
                setCode('');
                setMessage('');
              }}
            >
              Change email
            </button>
            <button className="text-xs underline" disabled={busy} onClick={() => void send()}>
              Resend code
            </button>
          </div>
        )}
        <p className="flex gap-2 text-xs text-muted-foreground mt-7">
          <ShieldCheck size={16} className="shrink-0" />
          New here? Ask the bakery to approve your email before placing an order.
        </p>
      </Card>
    </div>
  );
}
