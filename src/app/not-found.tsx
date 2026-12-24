import Link from 'next/link';
import { Button } from '@/components/ui/button';
export default function NotFound() {
  return (
    <div className="shell py-20">
      <h1 className="page-heading">This crumb got away.</h1>
      <p className="mb-6">We couldn’t find that page.</p>
      <Button asChild>
        <Link href="/">Back to our bakes</Link>
      </Button>
    </div>
  );
}
