'use client';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { RefreshCw, LogOut, Plus, PackageCheck, Users, Truck, CircleAlert } from 'lucide-react';
import { request } from '@/lib/client';
import { formatDate, label, londonDate, money } from '@/lib/utils';
import type { Category, DeliveryRules, Order, Product } from '@/lib/types';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Badge } from './ui/badge';
import { Input, Textarea } from './ui/input';
type Row = Record<string, unknown>;
type AdminData = {
  role: string;
  orders: Order[];
  products?: Product[];
  categories?: Category[];
  customers?: Row[];
  daily_stock?: Row[];
  delivery_rules?: DeliveryRules[];
  payment_attempts?: Row[];
  order_requests?: Row[];
  notifications?: Row[];
  audit_log?: Row[];
};
const blankProduct: Omit<Product, 'id'> = {
  name: '',
  description: '',
  price_pence: 500,
  image_path: '/images/bread.svg',
  category_id: null,
  ingredients: '',
  allergens: '',
  dietary: [],
  active: true,
};
export function Admin() {
  const [data, setData] = useState<AdminData | null>(null),
    [tab, setTab] = useState('Overview'),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [product, setProduct] = useState<Product | Omit<Product, 'id'>>(blankProduct);
  const load = useCallback(async () => {
    try {
      setData(await request<AdminData>('/api/admin'));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function save(action: string, values: unknown) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/api/admin', { action, data: values });
      setMessage('Saved.');
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const tabs =
    data?.role === 'fulfilment'
      ? ['Overview', 'Orders']
      : [
          'Overview',
          'Orders',
          'Customers',
          'Products',
          'Stock',
          'Delivery',
          'Payments',
          'Requests',
          'Notifications',
          'Audit',
        ];
  const today = londonDate();
  const todays = data?.orders.filter((o) => o.delivery_date === today) || [];
  const nextStatus: Record<string, string> = {
    paid: 'preparing',
    preparing: 'ready',
    ready: 'out_for_delivery',
    out_for_delivery: 'delivered',
  };
  const submit =
    (action: string, extract: (form: FormData) => unknown) =>
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      void save(action, extract(new FormData(e.currentTarget)));
    };
  return (
    <div className="shell py-10">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <div>
          <p className="eyebrow mb-2">The bakery · staff portal</p>
          <h1 className="page-heading">A good day in the making.</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(today)} · London time · MFA verified
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()}>
            <RefreshCw size={14} />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await request('/api/auth', { action: 'logout' });
              window.location.assign('/');
            }}
          >
            <LogOut size={14} />
            Sign out
          </Button>
        </div>
      </div>
      {error && (
        <p className="error-box mt-5" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice mt-5" role="status">
          {message}
        </p>
      )}
      {!data ? (
        <p className="mt-8" role="status">
          Loading staff portal…
        </p>
      ) : (
        <>
          <div className="admin-tabs" role="tablist" aria-label="Administration sections">
            {tabs.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => {
                  setTab(t);
                  setMessage('');
                }}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === 'Overview' && (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  [PackageCheck, 'Deliveries today', todays.length],
                  [
                    Users,
                    'Awaiting preparation',
                    data.orders.filter((o) => o.status === 'paid').length,
                  ],
                  [
                    Truck,
                    'Awaiting delivery',
                    data.orders.filter((o) => ['ready', 'out_for_delivery'].includes(o.status))
                      .length,
                  ],
                  [
                    CircleAlert,
                    'Payment reviews',
                    data.orders.filter((o) => !!o.review_reason).length,
                  ],
                ].map(([Icon, title, value]) => {
                  const I = Icon as typeof PackageCheck;
                  return (
                    <Card key={String(title)}>
                      <I size={21} className="mb-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">{String(title)}</p>
                      <p className="font-serif text-4xl mt-2">{String(value)}</p>
                    </Card>
                  );
                })}
              </div>
              <Card className="mt-5">
                <h2 className="font-serif text-2xl mb-3">What needs attention</h2>
                <p className="text-sm">
                  {data.orders.filter((o) => o.status === 'pending_payment').length} orders awaiting
                  payment. {(data.notifications || []).filter((n) => n.status === 'failed').length}{' '}
                  failed notifications.{' '}
                  {(data.order_requests || []).filter((n) => n.status === 'open').length} open
                  customer requests.
                </p>
                <p className="notice mt-4">
                  Payments are simulated locally. Delivery defaults in seed data are test values.
                  Configure real business rules before launch.
                </p>
              </Card>
            </>
          )}
          {tab === 'Orders' && (
            <div className="space-y-4">
              {data.orders
                .slice()
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .map((o) => (
                  <Card key={o.id}>
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <h2 className="font-serif text-xl">
                          Order #{o.number} · {money(o.total_pence)}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Delivery {formatDate(o.delivery_date)} · {o.address_snapshot.recipient}
                        </p>
                      </div>
                      <Badge>{label(o.status)}</Badge>
                    </div>
                    <p className="text-sm my-3">
                      {o.order_items.map((i) => `${i.quantity} × ${i.product_name}`).join(' · ')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {o.address_snapshot.line1}, {o.address_snapshot.line2}{' '}
                      {o.address_snapshot.city}, {o.address_snapshot.postcode} ·{' '}
                      {o.address_snapshot.phone}
                    </p>
                    {o.review_reason && (
                      <p className="error-box mt-3">
                        {o.review_reason} · Review payment before any further fulfilment.
                      </p>
                    )}
                    <div className="flex gap-2 mt-4">
                      {nextStatus[o.status] && (
                        <Button
                          size="sm"
                          disabled={busy || !!o.review_reason}
                          onClick={() =>
                            void save('transition', { id: o.id, status: nextStatus[o.status] })
                          }
                        >
                          Mark {label(nextStatus[o.status])}
                        </Button>
                      )}
                      {o.status === 'pending_payment' && data.role === 'admin' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void save('transition', { id: o.id, status: 'cancelled' })}
                        >
                          Cancel unpaid order
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
              {!data.orders.length && <p className="notice">No orders yet.</p>}
            </div>
          )}
          {tab === 'Customers' && (
            <>
              <Card className="mb-5">
                <h2 className="font-serif text-2xl mb-4">Approve a customer</h2>
                <form
                  onSubmit={submit('approve_customer', (f) => ({
                    name: f.get('name'),
                    email: f.get('email'),
                  }))}
                  className="grid sm:grid-cols-[1fr_1fr_auto] gap-3"
                >
                  <Field label="Name">
                    <Input name="name" required maxLength={100} />
                  </Field>
                  <Field label="Email">
                    <Input name="email" type="email" required />
                  </Field>
                  <Button disabled={busy} className="self-end" type="submit">
                    <Plus size={15} />
                    Approve email
                  </Button>
                </form>
                <p className="text-xs text-muted-foreground mt-3">
                  Creates a Supabase Auth account and customer record. No public registration or
                  password.
                </p>
              </Card>
              <Table
                headers={['Name', 'Email', 'Status', 'Action']}
                rows={(data.customers || []).map((c) => [
                  String(c.name),
                  String(c.email),
                  <Badge key="s">{String(c.status)}</Badge>,
                  <Button
                    key="a"
                    size="sm"
                    variant="outline"
                    disabled={busy || c.status === 'provisioning'}
                    onClick={() =>
                      void save('customer_status', {
                        id: c.id,
                        status: c.status === 'approved' ? 'suspended' : 'approved',
                      })
                    }
                  >
                    {c.status === 'approved' ? 'Suspend' : 'Approve'}
                  </Button>,
                ])}
              />
            </>
          )}
          {tab === 'Products' && (
            <div className="grid lg:grid-cols-[1fr_1.1fr] gap-6">
              <div className="space-y-3">
                {data.products?.map((p) => (
                  <Card key={p.id} className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <b className="text-sm">{p.name}</b>
                      <p className="text-xs">
                        {money(p.price_pence)} · {p.active ? 'Available' : 'Hidden'}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setProduct(p)}>
                      Edit
                    </Button>
                  </Card>
                ))}
                <Button variant="outline" onClick={() => setProduct(blankProduct)}>
                  New product
                </Button>
                <Card>
                  <h3 className="font-serif text-xl mb-3">Add category</h3>
                  <form
                    className="flex gap-2"
                    onSubmit={submit('category', (f) => ({ name: f.get('name') }))}
                  >
                    <Input
                      name="name"
                      placeholder="Category name"
                      aria-label="Category name"
                      required
                    />
                    <Button type="submit" disabled={busy}>
                      Add
                    </Button>
                  </form>
                </Card>
              </div>
              <Card>
                <h2 className="font-serif text-2xl mb-5">
                  {'id' in product ? 'Edit product' : 'New product'}
                </h2>
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save('product', product);
                  }}
                >
                  <Field label="Name">
                    <Input
                      required
                      value={product.name}
                      onChange={(e) => setProduct({ ...product, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Description">
                    <Textarea
                      value={product.description}
                      onChange={(e) => setProduct({ ...product, description: e.target.value })}
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Price (GBP)">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={product.price_pence / 100}
                        onChange={(e) =>
                          setProduct({
                            ...product,
                            price_pence: Math.round(Number(e.target.value) * 100),
                          })
                        }
                      />
                    </Field>
                    <Field label="Category">
                      <select
                        className="field-select"
                        value={product.category_id || ''}
                        onChange={(e) =>
                          setProduct({ ...product, category_id: e.target.value || null })
                        }
                      >
                        <option value="">Uncategorised</option>
                        {data.categories?.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <Field label="Ingredients">
                    <Textarea
                      value={product.ingredients}
                      onChange={(e) => setProduct({ ...product, ingredients: e.target.value })}
                    />
                  </Field>
                  <Field label="Allergens">
                    <Input
                      value={product.allergens}
                      onChange={(e) => setProduct({ ...product, allergens: e.target.value })}
                    />
                  </Field>
                  <Field label="Dietary labels (comma separated)">
                    <Input
                      key={`diet-${'id' in product ? product.id : 'new'}`}
                      defaultValue={product.dietary.join(', ')}
                      onBlur={(e) =>
                        setProduct({
                          ...product,
                          dietary: e.target.value
                            .split(',')
                            .map((x) => x.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </Field>
                  <Field label="Product image">
                    <Input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setBusy(true);
                        try {
                          const form = new FormData();
                          form.set('image', file);
                          const response = await fetch('/api/admin/images', {
                            method: 'POST',
                            body: form,
                          });
                          const result = await response.json();
                          if (!response.ok) throw new Error(result.error);
                          setProduct((p) => ({ ...p, image_path: result.path }));
                          setMessage('Image uploaded. Save the product to apply it.');
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                    <span className="text-xs text-muted-foreground">{product.image_path}</span>
                  </Field>
                  <label className="text-sm flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={product.active}
                      onChange={(e) => setProduct({ ...product, active: e.target.checked })}
                    />
                    Available in the catalogue
                  </label>
                  <Button type="submit" disabled={busy}>
                    Save product
                  </Button>
                </form>
              </Card>
            </div>
          )}
          {tab === 'Stock' && (
            <>
              <Card className="mb-5">
                <h2 className="font-serif text-2xl mb-4">Set daily stock</h2>
                <form
                  className="grid sm:grid-cols-4 gap-3"
                  onSubmit={submit('stock', (f) => ({
                    product_id: f.get('product'),
                    delivery_date: f.get('date'),
                    quantity: Number(f.get('quantity')),
                  }))}
                >
                  <Field label="Product">
                    <select name="product" className="field-select" required>
                      {data.products?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Delivery date">
                    <Input name="date" type="date" required min={today} />
                  </Field>
                  <Field label="Total stock">
                    <Input name="quantity" type="number" min="0" max="100000" required />
                  </Field>
                  <Button type="submit" disabled={busy} className="self-end">
                    Save stock
                  </Button>
                </form>
                <p className="text-xs text-muted-foreground mt-3">
                  Total stock cannot be reduced below reserved plus sold quantities. Missing dates
                  are unavailable.
                </p>
              </Card>
              <Table
                headers={['Product', 'Date', 'Total', 'Reserved', 'Sold', 'Available']}
                rows={(data.daily_stock || [])
                  .filter((s) => String(s.delivery_date) >= today)
                  .slice()
                  .sort((a, b) => String(a.delivery_date).localeCompare(String(b.delivery_date)))
                  .map((s) => [
                    data.products?.find((p) => p.id === s.product_id)?.name || '',
                    String(s.delivery_date),
                    String(s.quantity),
                    String(s.reserved),
                    String(s.sold),
                    String(Number(s.quantity) - Number(s.reserved) - Number(s.sold)),
                  ])}
              />
            </>
          )}
          {tab === 'Delivery' && data.delivery_rules?.[0] && (
            <DeliveryForm
              rules={data.delivery_rules[0]}
              busy={busy}
              save={(values) => save('delivery', values)}
            />
          )}
          {tab === 'Payments' && (
            <>
              <p className="notice mb-5">
                Exceptions require manual investigation. This portal cannot send live refunds or
                force an order to paid. A live provider and resolution policy must be agreed first.
              </p>
              <Table
                headers={['Attempt', 'Order', 'Provider', 'Amount', 'Status']}
                rows={(data.payment_attempts || []).map((p) => [
                  String(p.id).slice(0, 8),
                  `#${data.orders.find((o) => o.id === p.order_id)?.number || '?'}`,
                  String(p.provider),
                  money(Number(p.amount_pence)),
                  <Badge key="s">{String(p.status)}</Badge>,
                ])}
              />
            </>
          )}
          {tab === 'Requests' && (
            <div className="space-y-4">
              {data.order_requests?.map((r) => (
                <Card key={String(r.id)}>
                  <h2 className="font-serif text-xl">
                    {label(String(r.kind))} · {String(r.status)}
                  </h2>
                  <p className="text-sm my-3">{String(r.reason)}</p>
                  <p className="text-xs text-muted-foreground">{String(r.resolution || '')}</p>
                  {r.status === 'open' && (
                    <form
                      className="flex flex-wrap gap-3 mt-4"
                      onSubmit={submit('request', (f) => ({
                        id: r.id,
                        status: f.get('status'),
                        resolution: f.get('resolution'),
                      }))}
                    >
                      <Input
                        className="flex-1"
                        name="resolution"
                        placeholder="Review notes (required)"
                        aria-label="Review notes"
                        minLength={3}
                        required
                      />
                      <select name="status" className="field-select w-auto">
                        <option value="approved">Approve request</option>
                        <option value="rejected">Reject request</option>
                        <option value="resolved">Mark resolved</option>
                      </select>
                      <Button type="submit" disabled={busy}>
                        Save review
                      </Button>
                    </form>
                  )}
                </Card>
              ))}
            </div>
          )}
          {tab === 'Notifications' && (
            <Table
              headers={['Recipient', 'Subject', 'Status', 'Attempts', 'Action']}
              rows={(data.notifications || []).map((n) => [
                String(n.recipient),
                String(n.subject),
                String(n.status),
                String(n.attempts),
                n.status === 'failed' ? (
                  <Button
                    key="r"
                    size="sm"
                    disabled={busy}
                    onClick={() => void save('retry_notification', { id: n.id })}
                  >
                    Retry
                  </Button>
                ) : (
                  String(n.last_error || '')
                ),
              ])}
            />
          )}
          {tab === 'Audit' && (
            <Table
              headers={['When', 'Action', 'Entity']}
              rows={(data.audit_log || [])
                .slice()
                .reverse()
                .map((a) => [
                  formatDate(String(a.created_at)),
                  String(a.action),
                  String(a.entity_id || ''),
                ])}
            />
          )}
          <p className="text-xs text-muted-foreground mt-7">
            Local development · Up to 500 records per section · Refund approval records a review
            decision; it does not transfer funds.
          </p>
        </>
      )}
    </div>
  );
}
function Field({ label: caption, children }: { label: string; children: ReactNode }) {
  return (
    <label className="form-label">
      {caption}
      {children}
    </label>
  );
}
function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <Card className="overflow-x-auto p-3">
      <table className="admin-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="p-5 text-sm text-muted-foreground">Nothing to show yet.</p>}
    </Card>
  );
}
function DeliveryForm({
  rules,
  busy,
  save,
}: {
  rules: DeliveryRules;
  busy: boolean;
  save: (rules: DeliveryRules) => Promise<boolean>;
}) {
  const [value, setValue] = useState(rules);
  return (
    <Card className="max-w-2xl">
      <h2 className="font-serif text-2xl mb-5">Delivery & ordering rules</h2>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save(value);
        }}
      >
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={(e) => setValue({ ...value, enabled: e.target.checked })}
          />
          Accept delivery orders
        </label>
        <Field label="Postcode prefixes (comma separated)">
          <Input
            defaultValue={value.postcode_prefixes.join(', ')}
            onBlur={(e) =>
              setValue({
                ...value,
                postcode_prefixes: e.target.value
                  .toUpperCase()
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          {(
            [
              ['fee_pence', 'Delivery charge (pence)'],
              ['minimum_pence', 'Minimum subtotal (pence)'],
              ['lead_days', 'Minimum lead days'],
              ['reservation_minutes', 'Reservation minutes'],
            ] as const
          ).map(([key, caption]) => (
            <Field key={key} label={caption}>
              <Input
                type="number"
                required
                min="0"
                value={value[key]}
                onChange={(e) => setValue({ ...value, [key]: Number(e.target.value) })}
              />
            </Field>
          ))}
        </div>
        <Field label="Order cutoff (Europe/London)">
          <Input
            type="time"
            value={value.cutoff.slice(0, 5)}
            onChange={(e) => setValue({ ...value, cutoff: e.target.value })}
          />
        </Field>
        <fieldset>
          <legend className="text-xs font-semibold mb-3">Delivery days</legend>
          <div className="flex flex-wrap gap-4">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => (
              <label key={day} className="flex gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={value.delivery_days.includes(i)}
                  onChange={(e) =>
                    setValue({
                      ...value,
                      delivery_days: e.target.checked
                        ? [...value.delivery_days, i]
                        : value.delivery_days.filter((d) => d !== i),
                    })
                  }
                />
                {day}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Customer delivery information">
          <Textarea
            value={value.instructions}
            onChange={(e) => setValue({ ...value, instructions: e.target.value })}
          />
        </Field>
        <Button disabled={busy} type="submit">
          Save delivery rules
        </Button>
      </form>
    </Card>
  );
}
