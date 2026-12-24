'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { request } from '@/lib/client';
import { money, londonDate } from '@/lib/utils';
import type { Address, DeliveryRules, Product } from '@/lib/types';
import { useCart } from './cart-provider';
import { Card } from './ui/card';
import { Input } from './ui/input';
import { Button } from './ui/button';
export function Checkout({
  products,
  rules,
}: {
  products: Product[];
  rules: DeliveryRules | null;
}) {
  const cart = useCart(),
    router = useRouter(),
    key = useRef('');
  const [signed, setSigned] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [address, setAddress] = useState<Address>({
      recipient: '',
      line1: '',
      line2: '',
      city: '',
      postcode: '',
      phone: '',
    }),
    [date, setDate] = useState('');
  useEffect(() => {
    request<{ user: { customer?: { status: string } } | null }>('/api/auth')
      .then((data) => setSigned(data.user?.customer?.status === 'approved'))
      .catch(() => setSigned(false));
    key.current = crypto.randomUUID();
  }, []);
  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [cart.items]);
  const subtotal = cart.items.reduce(
    (n, item) =>
      n + (products.find((p) => p.id === item.productId)?.price_pence || 0) * item.quantity,
    0
  );
  async function submit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await request<{ orderId: string }>('/api/checkout', {
        items: cart.items,
        address,
        deliveryDate: date,
        idempotencyKey: key.current,
      });
      cart.clear();
      router.push(`/orders/${result.orderId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell py-12">
      <p className="eyebrow mb-3">Almost at your doorstep</p>
      <h1 className="page-heading">Make it a good morning.</h1>
      {!rules ? (
        <p className="notice mt-7">
          Checkout needs local database setup. Run <code>npm run local:setup</code> and restart the
          development server. No containers are required.
        </p>
      ) : signed === null ? (
        <p className="py-8" role="status">
          Checking your account…
        </p>
      ) : !signed ? (
        <Card className="max-w-lg mt-8">
          <LockKeyhole size={28} className="mb-4" />
          <h2 className="font-serif text-2xl mb-3">Sign in to place your order</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Checkout is available to approved customers. Your basket will be here when you return.
          </p>
          <Button asChild>
            <Link href="/login">
              Sign in with email
              <ArrowRight size={15} />
            </Link>
          </Button>
        </Card>
      ) : !cart.items.length ? (
        <p className="notice mt-6">
          Your basket is empty.{' '}
          <Link href="/#bakes" className="underline">
            Choose your favourites.
          </Link>
        </p>
      ) : (
        <form onSubmit={submit} className="grid lg:grid-cols-[1fr_350px] gap-8 mt-8">
          <Card>
            <h2 className="font-serif text-2xl mb-6">Where shall we deliver?</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {(['recipient', 'phone', 'line1', 'line2', 'city', 'postcode'] as const).map(
                (field) => (
                  <label
                    key={field}
                    className={`form-label ${field.startsWith('line') ? 'sm:col-span-2' : ''}`}
                  >
                    {
                      {
                        recipient: 'Full name',
                        phone: 'Contact number',
                        line1: 'Address line 1',
                        line2: 'Address line 2 (optional)',
                        city: 'Town or city',
                        postcode: 'Postcode',
                      }[field]
                    }
                    <Input
                      value={address[field]}
                      required={field !== 'line2'}
                      type={field === 'phone' ? 'tel' : 'text'}
                      autoComplete={
                        {
                          recipient: 'name',
                          phone: 'tel',
                          line1: 'address-line1',
                          line2: 'address-line2',
                          city: 'address-level2',
                          postcode: 'postal-code',
                        }[field]
                      }
                      maxLength={field === 'postcode' ? 10 : 150}
                      onChange={(e) => {
                        setAddress({ ...address, [field]: e.target.value });
                        key.current = crypto.randomUUID();
                      }}
                    />
                  </label>
                )
              )}
              <label className="form-label sm:col-span-2">
                Delivery date
                <Input
                  type="date"
                  value={date}
                  min={londonDate()}
                  required
                  onChange={(e) => {
                    setDate(e.target.value);
                    key.current = crypto.randomUUID();
                  }}
                />
              </label>
            </div>
            <p className="text-xs text-muted-foreground mt-4">
              Delivery days:{' '}
              {rules.delivery_days
                .map(
                  (d) =>
                    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
                      d
                    ]
                )
                .join(', ')}
              . Order before {rules.cutoff.slice(0, 5)} London time, at least {rules.lead_days}{' '}
              day(s) ahead. Availability is checked when you place your order.
            </p>
            <p className="notice mt-4">
              {rules.instructions || `Delivery areas: ${rules.postcode_prefixes.join(', ')}`}
            </p>
          </Card>
          <Card className="h-fit">
            <h2 className="font-serif text-2xl mb-5">Your order</h2>
            <div className="space-y-3 text-sm">
              {cart.items.map((item) => {
                const p = products.find((x) => x.id === item.productId);
                return (
                  <div key={item.productId} className="flex justify-between gap-3">
                    <span>
                      {item.quantity} × {p?.name || 'Unavailable item'}
                    </span>
                    <span>{money((p?.price_pence || 0) * item.quantity)}</span>
                  </div>
                );
              })}
              <div className="flex justify-between border-t border-border pt-4">
                <span>Delivery</span>
                <span>{money(rules.fee_pence)}</span>
              </div>
              <div className="flex justify-between font-semibold text-lg">
                <span>Total</span>
                <span>{money(subtotal + rules.fee_pence)}</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground my-5">
              Minimum products subtotal {money(rules.minimum_pence)}. Prices are in GBP. Stock is
              reserved for {rules.reservation_minutes} minutes after order creation.
            </p>
            {error && (
              <p role="alert" className="error-box mb-4">
                {error}
              </p>
            )}
            <Button disabled={busy || !rules.enabled} type="submit" className="w-full">
              {busy ? 'Reserving your bakes…' : 'Place order & continue'}
              <ArrowRight size={15} />
            </Button>
            <p className="text-[11px] text-muted-foreground mt-3">
              No payment is taken at this step. Local payment simulation follows on your order page.
            </p>
          </Card>
        </form>
      )}
    </div>
  );
}
