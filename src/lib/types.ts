export interface Product {
  id: string;
  name: string;
  description: string;
  price_pence: number;
  image_path: string;
  category_id: string | null;
  ingredients: string;
  allergens: string;
  dietary: string[];
  active: boolean;
}
export interface Category {
  id: string;
  name: string;
  sort_order: number;
}
export interface CartItem {
  productId: string;
  quantity: number;
}
export interface Address {
  recipient: string;
  line1: string;
  line2: string;
  city: string;
  postcode: string;
  phone: string;
}
export interface DeliveryRules {
  enabled: boolean;
  postcode_prefixes: string[];
  fee_pence: number;
  minimum_pence: number;
  delivery_days: number[];
  cutoff: string;
  lead_days: number;
  reservation_minutes: number;
  instructions: string;
}
export interface Order {
  id: string;
  number: number;
  customer_id: string;
  status: string;
  subtotal_pence: number;
  delivery_pence: number;
  total_pence: number;
  delivery_date: string;
  address_snapshot: Address;
  reservation_expires_at: string;
  reservation_state: string;
  review_reason: string | null;
  created_at: string;
  order_items: {
    product_name: string;
    quantity: number;
    price_pence: number;
    allergens_snapshot: string;
  }[];
  payment_attempts: PaymentAttempt[];
  order_status_history: { status: string; note: string; created_at: string }[];
}
export interface PaymentAttempt {
  id: string;
  order_id: string;
  provider: string;
  provider_reference: string;
  status: string;
  amount_pence: number;
  currency: string;
  expected_crypto: string;
  crypto_currency: string;
  network: string;
  checkout_url: string | null;
  expires_at: string;
  created_at: string;
}
