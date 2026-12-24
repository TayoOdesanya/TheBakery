import Link from 'next/link';
import { ArrowDown, Leaf, Truck, Wheat, ArrowUpRight } from 'lucide-react';
import { catalogue } from '@/lib/server/catalogue';
import { Button } from '@/components/ui/button';
import { Storefront } from '@/components/storefront';
export const dynamic = 'force-dynamic';
export default async function Home() {
  const data = await catalogue();
  return (
    <>
      {data.preview && (
        <div className="preview-banner">
          Storefront preview · Sample products · Ordering becomes available when local Supabase is
          running
        </div>
      )}
      <div className="shell">
        <section className="hero">
          <div>
            <div className="eyebrow flex gap-2 items-center">
              <span className="size-1.5 rounded-full bg-[#b77342]" />A little slower. A little
              better.
            </div>
            <h1>
              Good bread.
              <br />
              Better <em>mornings.</em>
            </h1>
            <p className="hero-copy">
              Honest ingredients, unhurried dough and a warm oven. Small-batch bakes, made with care
              and delivered to your door.
            </p>
            <div className="flex gap-3 items-center mt-7">
              <Button asChild>
                <Link href="#bakes">
                  Explore our bakes <ArrowDown size={15} />
                </Link>
              </Button>
              <span className="text-xs text-muted-foreground ml-1">
                Freshly baked.
                <br />
                Always worth the wait.
              </span>
            </div>
            <p className="mt-7 text-[11px] tracking-wide text-muted-foreground">
              HANDCRAFTED &nbsp; / &nbsp; SMALL BATCHES &nbsp; / &nbsp; LOCAL DELIVERY
            </p>
          </div>
          <div className="hero-art">
            <img
              src="/images/hero.svg"
              alt="An illustrated golden sourdough loaf on a linen-covered bakery table"
            />
            <div className="hero-stamp">
              Baked slowly.
              <br />
              <em>Enjoyed fully.</em>
            </div>
          </div>
        </section>
        <div className="promise-strip">
          <span>
            <Wheat size={17} strokeWidth={1.5} />
            Thoughtfully sourced ingredients
          </span>
          <span>
            <Leaf size={17} strokeWidth={1.5} />
            Made by hand, in small batches
          </span>
          <span>
            <Truck size={18} strokeWidth={1.5} />A little bakery joy, delivered
          </span>
        </div>
        <Storefront products={data.products} categories={data.categories} />
        <section className="story-banner">
          <div>
            <p className="eyebrow">From our oven to your table</p>
            <h2>Simple things, done properly.</h2>
            <p>
              Pick your favourites, choose a delivery day and leave the baking to us. Approved
              customers can check out securely with cryptocurrency.
            </p>
            <Link
              href="/information"
              className="text-xs font-semibold inline-flex items-center gap-2 mt-4"
            >
              How ordering works <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="steps">
            <span>
              <b>01</b>Find your favourites
            </span>
            <span>
              <b>02</b>Choose your day
            </span>
            <span>
              <b>03</b>Enjoy every crumb
            </span>
          </div>
        </section>
      </div>
    </>
  );
}
