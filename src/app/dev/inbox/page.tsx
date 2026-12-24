import { localMode } from '@/lib/local/config';
import { notFound } from 'next/navigation';
import { LocalInbox } from '@/components/local-inbox';
export const dynamic = 'force-dynamic';
export default function Page() {
  if (!localMode() || process.env.NODE_ENV === 'production') notFound();
  return <LocalInbox />;
}
