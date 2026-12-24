'use client';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="shell py-20">
      <h1 className="page-heading">A little hiccup.</h1>
      <p className="text-muted-foreground mb-6">
        We couldn’t load this page. Please check the local services and try again.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
