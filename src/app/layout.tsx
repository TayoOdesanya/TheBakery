import type { Metadata } from 'next';
import Link from 'next/link';
import { CartProvider } from '@/components/cart-provider';
import { Header } from '@/components/header';
import './globals.css';
import { localMode } from '@/lib/local/config';
export const metadata: Metadata = {
  title: { default: 'The Bakery | Good bread. Better mornings.', template: '%s | The Bakery' },
  description:
    'Slow-fermented bread, buttery pastries and small moments of joy. Browse our bakes and order for local delivery.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" data-scroll-behavior="smooth">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-3"
        >
          Skip to content
        </a>
        <CartProvider>
          <Header />
          {localMode() && (
            <div className="preview-banner">
              Local test mode · Authentication and payments are simulated ·{' '}
              <Link href="/dev/inbox" className="underline">
                Development inbox
              </Link>
            </div>
          )}
          <main id="main">{children}</main>
          <footer>
            <div className="shell flex justify-between">
              <span>Small batches. Simple ingredients. Made with care.</span>
              <nav aria-label="Footer" className="flex flex-wrap gap-5">
                <Link href="/orders">Your orders</Link>
                <Link href="/login">Customer sign in</Link>
                <Link href="/admin">Staff portal</Link>
                <Link href="/information">Delivery & allergens</Link>
              </nav>
            </div>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
