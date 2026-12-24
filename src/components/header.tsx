'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShoppingBag, Wheat, ArrowUpRight } from 'lucide-react';
import { useCart } from './cart-provider';
export function Header() {
  const { items } = useCart();
  const path = usePathname();
  return (
    <header className="site-header">
      <div className="shell flex items-center justify-between gap-4 py-5">
        <Link href="/" className="brand">
          <Wheat size={29} strokeWidth={1.5} />
          <span>
            the bakery<span className="brand-dot">.</span>
          </span>
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-4 sm:gap-7 text-sm">
          <Link href="/#bakes" className={path === '/' ? 'nav-active' : ''}>
            Our bakes
          </Link>
          <Link href="/orders" className="hidden sm:inline">
            Your orders
          </Link>
          <Link href="/login" className="hidden sm:inline">
            Sign in <ArrowUpRight className="inline" size={13} />
          </Link>
          <Link
            href="/cart"
            className="cart-link"
            aria-label={`Basket, ${items.reduce((n, x) => n + x.quantity, 0)} items`}
          >
            <ShoppingBag size={19} />
            <span className="hidden sm:inline">Basket</span>
            <span className="cart-count">{items.reduce((n, x) => n + x.quantity, 0)}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
