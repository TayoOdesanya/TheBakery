import { z } from 'zod';
import { api, body, dbCheck, json } from '@/lib/server/http';
import { requireStaff, HttpError } from '@/lib/server/auth';
import { serviceClient } from '@/lib/supabase/server';
import { deliverySchema, emailSchema, productSchema } from '@/lib/validation';
import { localMode } from '@/lib/local/config';
import { approveLocalCustomer } from '@/lib/local/auth';
export const GET = api(async () => {
  const actor = await requireStaff();
  const db = serviceClient();
  const tables =
    actor.staff!.role === 'admin'
      ? [
          'customers',
          'products',
          'categories',
          'daily_stock',
          'delivery_rules',
          'orders',
          'payment_attempts',
          'order_requests',
          'notifications',
          'audit_log',
        ]
      : ['orders'];
  const result: Record<string, unknown> = { role: actor.staff!.role };
  for (const table of tables) {
    const { data, error } = await db
      .from(table)
      .select(table === 'orders' ? '*,order_items(*)' : '*')
      .limit(500);
    dbCheck(error);
    result[table] = data;
  }
  return json(result);
});
export const POST = api(async (request) => {
  const input = await body(request);
  if (input.action === 'transition') {
    const actor = await requireStaff();
    const data = z
      .object({
        id: z.uuid(),
        status: z.enum(['preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled']),
        note: z.string().max(1000).default(''),
      })
      .parse(input.data);
    const { error } = await actor.db.rpc('transition_order', {
      p_order: data.id,
      p_status: data.status,
      p_note: data.note,
    });
    dbCheck(error);
    return json({ ok: true });
  }
  const actor = await requireStaff(true);
  if (input.action === 'approve_customer') {
    const data = z
      .object({ email: emailSchema, name: z.string().trim().min(1).max(100) })
      .parse(input.data);
    if (localMode()) {
      try {
        await approveLocalCustomer(data.email, data.name, actor.user.id);
      } catch (error) {
        throw new HttpError(
          409,
          error instanceof Error && error.message.startsWith('This customer')
            ? error.message
            : 'Local customer approval could not be completed.'
        );
      }
      return json({ ok: true }, 201);
    }
    const db = serviceClient();
    // Auth and application records span two APIs. Keep the record non-orderable until both exist.
    const existing = await db
      .from('customers')
      .select('id,auth_user_id,status')
      .eq('email', data.email)
      .maybeSingle();
    dbCheck(existing.error);
    if (existing.data?.auth_user_id)
      throw new HttpError(409, 'This customer already exists. Use the account status controls.');
    const record = await db
      .from('customers')
      .upsert(
        { email: data.email, name: data.name, status: 'provisioning' },
        { onConflict: 'email' }
      )
      .select('id')
      .single();
    dbCheck(record.error);
    const { data: created, error: authError } = await db.auth.admin.createUser({
      email: data.email,
      email_confirm: true,
    });
    if (authError || !created.user) {
      throw new HttpError(
        409,
        'Account creation needs review. The customer remains unapproved; no ordering access was granted.'
      );
    }
    const update = await db
      .from('customers')
      .update({ auth_user_id: created.user.id, status: 'approved' })
      .eq('id', record.data!.id);
    if (update.error) {
      await db.auth.admin.deleteUser(created.user.id);
      throw new HttpError(500, 'Approval did not complete. Please retry.');
    }
    const audit = await db
      .from('audit_log')
      .insert({ actor_id: actor.user.id, action: 'customer.approved', entity_id: record.data!.id });
    dbCheck(audit.error);
    return json({ ok: true }, 201);
  }
  let data: unknown;
  switch (input.action) {
    case 'product':
      data = productSchema.parse(input.data);
      break;
    case 'category':
      data = z
        .object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(100) })
        .parse(input.data);
      break;
    case 'stock':
      data = z
        .object({
          product_id: z.uuid(),
          delivery_date: z.iso.date(),
          quantity: z.number().int().min(0).max(100000),
        })
        .parse(input.data);
      break;
    case 'customer_status':
      data = z
        .object({ id: z.uuid(), status: z.enum(['approved', 'suspended']) })
        .parse(input.data);
      break;
    case 'delivery':
      data = deliverySchema.parse(input.data);
      break;
    case 'request':
      data = z
        .object({
          id: z.uuid(),
          status: z.enum(['approved', 'rejected', 'resolved']),
          resolution: z.string().trim().min(3).max(1000),
        })
        .parse(input.data);
      break;
    case 'retry_notification':
      data = z.object({ id: z.uuid() }).parse(input.data);
      break;
    default:
      throw new HttpError(400, 'Unknown action.');
  }
  const { error } = await actor.db.rpc('admin_write', { p_action: input.action, p_data: data });
  dbCheck(error);
  return json({ ok: true });
}, true);
