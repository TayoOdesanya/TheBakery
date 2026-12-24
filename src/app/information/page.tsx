import { deliveryRules } from '@/lib/server/catalogue';
import { money } from '@/lib/utils';
export const dynamic = 'force-dynamic';
export default async function Information() {
  const rules = await deliveryRules();
  return (
    <div className="shell py-14 max-w-3xl">
      <p className="eyebrow mb-3">The details</p>
      <h1 className="page-heading">A good bake starts with care.</h1>
      <div className="space-y-7 mt-8">
        <section>
          <h2 className="font-serif text-2xl mb-2">Ordering & delivery</h2>
          <p>
            Everyone is welcome to browse. To order, your email must first be approved by the
            bakery. Sign in using the six-digit code sent to your email; no password is needed.
          </p>
          {rules ? (
            <p className="mt-3">
              Delivery: {rules.enabled ? rules.postcode_prefixes.join(', ') : 'not yet available'}.
              Minimum order {money(rules.minimum_pence)}. Delivery charge {money(rules.fee_pence)}.{' '}
              {rules.instructions}
            </p>
          ) : (
            <p className="notice mt-3">
              This is a storefront preview. Run local setup to enable delivery rules and ordering
              without containers.
            </p>
          )}
        </section>
        <section>
          <h2 className="font-serif text-2xl mb-2">Ingredients & allergens</h2>
          <p>
            Ingredients and allergens are listed with each product. Our kitchen handles wheat, milk,
            eggs, nuts, sesame and other allergens, so we cannot guarantee an allergen-free
            environment. Please contact the bakery before ordering if you have an allergy. Dietary
            labels describe recipes, not allergen safety.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-2xl mb-2">Payments & order changes</h2>
          <p>
            Prices are in GBP. Cryptocurrency conversion will be handled by our hosted payment
            partner once selected. Until then, payments are simulated locally and no real funds are
            accepted. Cancellation and refund requests can be submitted from your order page for
            staff review.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-2xl mb-2">Your information</h2>
          <p>
            We use your approved email, delivery address and order details to provide this service.
            This development site is not ready for real customer data. Final business contact
            details, privacy information, retention periods and trading terms must be agreed before
            launch.
          </p>
        </section>
      </div>
    </div>
  );
}
