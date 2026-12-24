import { createTransport } from 'nodemailer';
import type { SupabaseClient } from '@supabase/supabase-js';
import { simulatedProvider } from '@/lib/payments/provider';
import type { PaymentAttempt } from '@/lib/types';
export function retryDelay(attempt: number) {
  return Math.min(3600, 30 * 2 ** Math.max(0, attempt - 1));
}
export async function runJobs(
  db: SupabaseClient,
  send?: (message: { to: string; subject: string; text: string }) => Promise<unknown>
) {
  const expiry = await db.rpc('expire_reservations');
  if (expiry.error) throw new Error('Reservation expiry failed');
  const { data: payments, error: paymentError } = await db
    .from('payment_attempts')
    .select('*')
    .in('status', ['created', 'pending'])
    .order('created_at')
    .limit(100);
  if (paymentError) throw new Error('Payment reconciliation query failed');
  for (const payment of payments as PaymentAttempt[]) {
    if (payment.provider !== 'simulated') throw new Error('No live payment adapter is configured');
    const event = await simulatedProvider.reconcile(payment);
    if (event) throw new Error('Unexpected event from simulator');
  }
  const { data: messages, error } = await db.rpc('claim_notifications', { p_limit: 10 });
  if (error) throw new Error('Notification claim failed');
  let delivered = 0,
    failed = 0;
  const transport = send
    ? null
    : createTransport({
        host: process.env.SMTP_HOST || '127.0.0.1',
        port: Number(process.env.SMTP_PORT || 54325),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
        connectionTimeout: 10000,
        socketTimeout: 20000,
        greetingTimeout: 10000,
      });
  for (const message of messages || []) {
    try {
      const mail = { to: message.recipient, subject: message.subject, text: message.body };
      if (send) await send(mail);
      else
        await transport!.sendMail({
          from: process.env.SMTP_FROM || 'The Bakery <bakery@localhost.test>',
          ...mail,
          messageId: `<${message.id}@bakery.local>`,
        });
      const update = await db
        .from('notifications')
        .update({ status: 'sent', locked_until: null, lock_token: null, last_error: null })
        .eq('id', message.id)
        .eq('lock_token', message.lock_token);
      if (update.error) throw new Error('Notification acknowledgement failed');
      delivered++;
    } catch {
      // SMTP delivery is at least once: an interrupted acknowledgement can cause a retry.
      const update = await db
        .from('notifications')
        .update({
          status: message.attempts >= 5 ? 'failed' : 'pending',
          locked_until: null,
          lock_token: null,
          next_attempt_at: new Date(Date.now() + retryDelay(message.attempts) * 1000).toISOString(),
          last_error: 'Delivery failed. Check SMTP connectivity and sender configuration.',
        })
        .eq('id', message.id)
        .eq('lock_token', message.lock_token);
      if (update.error) throw new Error('Notification retry could not be persisted');
      failed++;
    }
  }
  return { expired: expiry.data, reconciled: payments?.length || 0, delivered, failed };
}
