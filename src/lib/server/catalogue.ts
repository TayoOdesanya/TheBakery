import 'server-only';
import { isConfigured } from '@/lib/supabase/config';
import { serviceClient } from '@/lib/supabase/server';
import { previewCategories, previewProducts } from '@/lib/preview';
import type { Category, DeliveryRules, Product } from '@/lib/types';
import { localMode } from '@/lib/local/config';
export async function catalogue() {
  if (!isConfigured())
    return { products: previewProducts, categories: previewCategories, preview: true };
  const db = serviceClient();
  const [products, categories] = await Promise.all([
    db.from('products').select('*').eq('active', true).order('created_at'),
    db.from('categories').select('*').order('sort_order'),
  ]);
  if (products.error || categories.error) throw new Error('Catalogue unavailable');
  return {
    products: products.data as Product[],
    categories: categories.data as Category[],
    preview: false,
  };
}
export async function deliveryRules(): Promise<DeliveryRules | null> {
  if (!isConfigured()) return null;
  const { data, error } = await serviceClient()
    .from('delivery_rules')
    .select('*')
    .eq('id', true)
    .single();
  if (error) throw new Error('Delivery settings unavailable');
  return data;
}
export function productImage(path: string) {
  if (path.startsWith('/images/')) return path;
  if (localMode()) return `/api/local/images/${path.replace(/^products\//, '')}`;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/products/${path.replace(/^products\//, '')}`;
}
