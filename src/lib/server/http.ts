import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { HttpError } from './auth';
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function assertOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const expected = new URL(process.env.APP_URL || 'http://127.0.0.1:3000').origin;
  if (!origin || origin !== expected) throw new HttpError(403, 'Request origin is not allowed.');
}
export async function body(request: Request) {
  if (Number(request.headers.get('content-length') || 0) > 65536)
    throw new HttpError(413, 'Request too large.');
  const text = await request.text();
  if (text.length > 65536) throw new HttpError(413, 'Request too large.');
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Invalid JSON.');
  }
}
export function api(handler: (request: Request) => Promise<Response>, mutation = false) {
  return async (request: Request) => {
    try {
      if (mutation) assertOrigin(request);
      return await handler(request);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      if (error instanceof ZodError)
        return json(
          { error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
          400
        );
      // Never return database internals or credentials to clients.
      console.error('[api]', error instanceof Error ? error.name : 'Unknown error');
      return json({ error: 'The request could not be completed. Please try again.' }, 500);
    }
  };
}
export function dbCheck(error: { message: string } | null) {
  if (error)
    throw new HttpError(
      400,
      error.message.includes('exception')
        ? 'The operation could not be completed.'
        : safeDbMessage(error.message)
    );
}
function safeDbMessage(message: string) {
  if (message.includes('daily_stock') && message.includes('check constraint'))
    return 'Stock cannot be lower than the reserved and sold quantities.';
  const allowed = [
    'Approved customer',
    'Delivery is not',
    'Enter a valid UK',
    'Postcode outside',
    'Complete the delivery',
    'Delivery date unavailable',
    'Select between',
    'Duplicate products',
    'Invalid quantity',
    'Product unavailable',
    'Insufficient stock',
    'Minimum order',
    'Invalid order transition',
    'Order not found',
    'Stock cannot',
  ];
  return allowed.some((prefix) => message.startsWith(prefix))
    ? message
    : 'The operation could not be completed. Please refresh and try again.';
}
