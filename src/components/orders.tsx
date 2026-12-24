'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, RefreshCw, LogOut } from 'lucide-react';
import type { Order } from '@/lib/types';
import { request } from '@/lib/client';
import { formatDate, label, money } from '@/lib/utils';
import { Card } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Textarea } from './ui/input';
export function Orders({ orderId }: { orderId?: string }) {
  const [orders, setOrders] = useState<Order[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [reason, setReason] = useState(''),
    [message, setMessage] = useState('');
  const load = useCallback(async () => {
    try {
      const data = await request<{ orders: Order[] }>('/api/orders');
      setOrders(data.orders);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => clearInterval(timer);
  }, [load]);
  async function pay(id: string) {
    setBusy(true);
    setError('');
    try {
      const data = await request<{ checkoutUrl: string }>('/api/payments', { orderId: id });
      window.location.assign(data.checkoutUrl);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function review(id: string, kind: string) {
    setBusy(true);
    try {
      await request('/api/orders', { orderId: id, kind, reason });
      setMessage('Your request has been sent to the bakery for review.');
      setReason('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const visible = orderId ? orders.filter((o) => o.id === orderId) : orders;
  return (
    <div className="shell py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">From our oven to your door</p>
          <h1 className="page-heading">{orderId ? 'Your order.' : 'Your orders.'}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw size={13} />
            Refresh
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await request('/api/auth', { action: 'logout' });
              window.location.assign('/');
            }}
          >
            <LogOut size={13} />
            Sign out
          </Button>
        </div>
      </div>
      {error && (
        <div className="error-box mt-6" role="alert">
          {error}{' '}
          <Link href="/login" className="underline">
            Sign in
          </Link>
        </div>
      )}
      {loading ? (
        <p role="status" className="mt-8">
          Loading your orders…
        </p>
      ) : (
        <div className="space-y-6 mt-8">
          {visible.map((order) => (
            <Card key={order.id}>
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl">Order #{order.number}</h2>
                  <p className="text-xs text-muted-foreground">
                    Placed {formatDate(order.created_at)} · Delivery{' '}
                    {formatDate(order.delivery_date)}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Badge>{label(order.status)}</Badge>
                  <b>{money(order.total_pence)}</b>
                </div>
              </div>
              <div className="mt-5 divide-y divide-border">
                {order.order_items.map((item, i) => (
                  <div key={i} className="flex justify-between gap-4 py-2 text-sm">
                    <span>
                      {item.quantity} × {item.product_name}
                    </span>
                    <span>{money(item.price_pence * item.quantity)}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Delivery {money(order.delivery_pence)} · {order.address_snapshot.line1},{' '}
                {order.address_snapshot.city}, {order.address_snapshot.postcode}
              </p>
              {order.review_reason && (
                <p className="notice mt-4">
                  Payment needs staff review: {order.review_reason}. Please do not send another
                  payment.
                </p>
              )}
              {order.status === 'pending_payment' && (
                <div className="flex flex-wrap items-center gap-4 mt-5">
                  <Button disabled={busy} onClick={() => void pay(order.id)}>
                    Continue to test payment
                    <ArrowRight size={15} />
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Reservation ends{' '}
                    {new Date(order.reservation_expires_at).toLocaleTimeString('en-GB', {
                      timeZone: 'Europe/London',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    London time.
                  </p>
                </div>
              )}
              {!orderId ? (
                <Link href={`/orders/${order.id}`} className="inline-block mt-5 text-xs underline">
                  View order & delivery progress
                </Link>
              ) : (
                <>
                  <h3 className="font-semibold text-sm mt-7 mb-3">Order progress</h3>
                  <ol className="border-l border-border ml-2 pl-5 space-y-3 text-sm">
                    {[...order.order_status_history]
                      .sort((a, b) => a.created_at.localeCompare(b.created_at))
                      .map((event, i) => (
                        <li key={i}>
                          <span className="capitalize">{label(event.status)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {formatDate(event.created_at)} {event.note}
                          </span>
                        </li>
                      ))}
                  </ol>
                  <details className="mt-6">
                    <summary>Request a cancellation or refund</summary>
                    <p className="text-xs text-muted-foreground my-3">
                      The bakery reviews requests manually. Sending a request does not cancel the
                      order or issue a refund.
                    </p>
                    <label className="form-label">
                      Tell us what happened
                      <Textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={1000}
                      />
                    </label>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || reason.trim().length < 5}
                        onClick={() => void review(order.id, 'cancellation')}
                      >
                        Request cancellation
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || reason.trim().length < 5}
                        onClick={() => void review(order.id, 'refund')}
                      >
                        Request refund review
                      </Button>
                    </div>
                  </details>
                </>
              )}
            </Card>
          ))}
          {!visible.length && !error && (
            <p className="notice">
              {orderId
                ? 'Order not found or unavailable to this account.'
                : 'No orders yet. Your next good morning is waiting.'}{' '}
              <Link href="/#bakes" className="underline">
                Browse our bakes.
              </Link>
            </p>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="notice mt-5">
          {message}
        </p>
      )}
    </div>
  );
}
