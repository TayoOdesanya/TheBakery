'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import { request } from '@/lib/client';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { useHydrated } from '@/hooks/use-hydrated';
export function SimulatedCheckout({ paymentId }: { paymentId: string }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function simulate(outcome: string) {
    setBusy(true);
    try {
      const data = await request<{ orderId: string }>('/api/payments', { paymentId, outcome });
      router.push(`/orders/${data.orderId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell max-w-xl py-16">
      <Card>
        <FlaskConical size={32} className="mb-5" />
        <p className="eyebrow">Local development only</p>
        <h1 className="page-heading text-4xl mt-3">Test a payment.</h1>
        <p className="text-sm text-muted-foreground my-5">
          This simulates hosted checkout. No cryptocurrency is sent or received. Choose an outcome
          to exercise the order and stock rules.
        </p>
        <div className="grid gap-3">
          {[
            ['confirmed', 'Simulate exact payment'],
            ['partial', 'Simulate underpayment'],
            ['overpaid', 'Simulate overpayment'],
            ['failed', 'Simulate failed payment'],
          ].map(([value, text]) => (
            <Button
              key={value}
              variant={value === 'confirmed' ? 'default' : 'outline'}
              disabled={busy || !hydrated}
              onClick={() => void simulate(value)}
            >
              {text}
            </Button>
          ))}
        </div>
        {error && (
          <p role="alert" className="error-box mt-4">
            {error}
          </p>
        )}
      </Card>
    </div>
  );
}
