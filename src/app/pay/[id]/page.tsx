import { SimulatedCheckout } from '@/components/simulated-checkout';
import { simulationEnabled } from '@/lib/payments/provider';
import { notFound } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!simulationEnabled()) notFound();
  return <SimulatedCheckout paymentId={(await params).id} />;
}
