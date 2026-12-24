import { catalogue, deliveryRules } from '@/lib/server/catalogue';
import { Checkout } from '@/components/checkout';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const [data, rules] = await Promise.all([catalogue(), deliveryRules()]);
  return <Checkout products={data.products} rules={rules} />;
}
