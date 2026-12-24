'use client';
import Link from 'next/link';
import { Minus, Plus, ShoppingBag, ArrowRight, Trash2 } from 'lucide-react';
import { useCart } from './cart-provider';
import { money } from '@/lib/utils';
import type { Product } from '@/lib/types';
import { Button } from './ui/button';
import { Card } from './ui/card';
export function Basket({ products }: { products: Product[] }) {
  const cart = useCart();
  const total = cart.items.reduce(
    (n, item) =>
      n + (products.find((p) => p.id === item.productId)?.price_pence || 0) * item.quantity,
    0
  );
  return (
    <div className="shell py-12">
      <p className="eyebrow mb-3">Your good morning starts here</p>
      <h1 className="page-heading">A basket of good things.</h1>
      {!cart.ready ? (
        <p className="py-12" role="status">
          Loading your basket…
        </p>
      ) : !cart.items.length ? (
        <Card className="my-8 text-center py-14">
          <ShoppingBag className="mx-auto mb-4" size={35} strokeWidth={1} />
          <p className="text-muted-foreground mb-5">Your basket is waiting for something lovely.</p>
          <Button asChild>
            <Link href="/#bakes">Explore our bakes</Link>
          </Button>
        </Card>
      ) : (
        <div className="grid lg:grid-cols-[1fr_340px] gap-8 mt-8">
          <Card className="divide-y divide-border">
            {cart.items.map((item) => {
              const product = products.find((p) => p.id === item.productId);
              return (
                <div
                  key={item.productId}
                  className="flex gap-4 items-center py-5 first:pt-0 last:pb-0"
                >
                  <div className="flex-1">
                    <h2 className="font-serif text-lg">{product?.name || 'Unavailable product'}</h2>
                    <p className="text-sm text-muted-foreground">
                      {product ? money(product.price_pence) : 'Please remove this item'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove one ${product?.name}`}
                      onClick={() => cart.setQuantity(item.productId, item.quantity - 1)}
                    >
                      <Minus size={15} />
                    </Button>
                    <span className="text-sm min-w-5 text-center">{item.quantity}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Add one ${product?.name}`}
                      onClick={() => cart.add(item.productId)}
                    >
                      <Plus size={15} />
                    </Button>
                  </div>
                  <span className="text-sm font-semibold min-w-16 text-right">
                    {money((product?.price_pence || 0) * item.quantity)}
                  </span>
                  <button
                    aria-label={`Remove ${product?.name} from basket`}
                    onClick={() => cart.setQuantity(item.productId, 0)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </Card>
          <Card className="h-fit">
            <h2 className="font-serif text-2xl mb-5">Your basket</h2>
            <div className="flex justify-between mb-3">
              <span>Subtotal</span>
              <b>{money(total)}</b>
            </div>
            <p className="text-xs text-muted-foreground mb-6">
              Delivery and availability are confirmed at checkout. Stock is reserved only when your
              order is placed.
            </p>
            <Button asChild className="w-full">
              <Link href="/checkout">
                Continue to checkout
                <ArrowRight size={16} />
              </Link>
            </Button>
            <Link href="/#bakes" className="block text-center text-xs mt-4 underline">
              A few more good things
            </Link>
          </Card>
        </div>
      )}
    </div>
  );
}
