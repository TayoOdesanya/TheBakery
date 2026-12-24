'use client';
import { useState } from 'react';
import { Plus, Check } from 'lucide-react';
import type { Product, Category } from '@/lib/types';
import { money } from '@/lib/utils';
import { Button } from './ui/button';
import { useCart } from './cart-provider';
export function Storefront({
  products,
  categories,
}: {
  products: Product[];
  categories: Category[];
}) {
  const [category, setCategory] = useState('all'),
    [added, setAdded] = useState('');
  const cart = useCart();
  return (
    <section id="bakes">
      <div className="section-heading">
        <div>
          <p className="eyebrow mb-2">The good stuff</p>
          <h2>Fresh from the oven</h2>
        </div>
        <p className="text-sm text-muted-foreground max-w-64">
          Everyday favourites and little indulgences. What will you bring to the table?
        </p>
      </div>
      <div className="category-tabs" aria-label="Product categories">
        {[{ id: 'all', name: 'All bakes' }, ...categories].map((c) => (
          <button
            key={c.id}
            className="category-tab"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="product-grid">
        {products
          .filter((p) => category === 'all' || p.category_id === category)
          .map((p) => (
            <article key={p.id} className="product-card animate-in">
              <div className="product-image">
                <img
                  src={
                    p.image_path.startsWith('/images/')
                      ? p.image_path
                      : process.env.NEXT_PUBLIC_BAKERY_RUNTIME === 'local'
                        ? `/api/local/images/${p.image_path.replace(/^products\//, '')}`
                        : `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/products/${p.image_path.replace(/^products\//, '')}`
                  }
                  alt={p.name}
                  loading="lazy"
                />
                {p.dietary[0] && <span className="product-diet">{p.dietary[0]}</span>}
              </div>
              <div className="flex justify-between gap-3 items-start mt-4">
                <h3>{p.name}</h3>
                <span className="text-sm font-semibold whitespace-nowrap">
                  {money(p.price_pence)}
                </span>
              </div>
              <p className="mt-2">{p.description}</p>
              <details>
                <summary>Ingredients & allergens</summary>
                <p>
                  {p.ingredients}
                  <br />
                  <strong>Contains: {p.allergens || 'Ask us for allergen information.'}</strong>
                  <br />
                  Prepared in a kitchen handling gluten, milk, eggs, nuts and sesame.
                </p>
              </details>
              <Button
                className="w-full mt-4"
                variant="outline"
                size="sm"
                disabled={!cart.ready}
                aria-label={`Add ${p.name} to basket`}
                onClick={() => {
                  cart.add(p.id);
                  setAdded(p.id);
                  setTimeout(() => setAdded(''), 1500);
                }}
              >
                {added === p.id ? (
                  <>
                    <Check size={14} />
                    Added to basket
                  </>
                ) : (
                  <>
                    <Plus size={14} />
                    Add to basket
                  </>
                )}
              </Button>
            </article>
          ))}
      </div>
      {!products.length && (
        <p className="notice">Our next batch is on its way. Please check back soon.</p>
      )}
      <p className="sr-only" aria-live="polite">
        {added ? 'Item added to basket' : ''}
      </p>
    </section>
  );
}
