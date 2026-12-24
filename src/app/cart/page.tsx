import { catalogue } from '@/lib/server/catalogue';
import { Basket } from '@/components/basket';
export const dynamic = 'force-dynamic';
export default async function Cart() {
  return <Basket products={(await catalogue()).products} />;
}
