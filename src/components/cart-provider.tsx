'use client';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import type { CartItem } from '@/lib/types';
type Cart = {
  items: CartItem[];
  ready: boolean;
  setQuantity: (id: string, quantity: number) => void;
  add: (id: string) => void;
  clear: () => void;
};
const Context = createContext<Cart | null>(null);
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]),
    [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('bakery-cart-v2') || '[]');
      if (Array.isArray(stored))
        setItems(
          stored
            .filter(
              (x) =>
                typeof x.productId === 'string' &&
                Number.isInteger(x.quantity) &&
                x.quantity > 0 &&
                x.quantity <= 99
            )
            .slice(0, 30)
        );
    } catch {
      /* Ignore malformed local carts. */
    }
    setReady(true);
  }, []);
  useLayoutEffect(() => {
    if (ready) localStorage.setItem('bakery-cart-v2', JSON.stringify(items));
  }, [items, ready]);
  const setQuantity = (id: string, quantity: number) =>
    setItems((old) =>
      quantity <= 0
        ? old.filter((x) => x.productId !== id)
        : old.some((x) => x.productId === id)
          ? old.map((x) => (x.productId === id ? { ...x, quantity: Math.min(quantity, 99) } : x))
          : [...old, { productId: id, quantity: Math.min(quantity, 99) }]
    );
  const add = (id: string) =>
    setItems((old) =>
      old.some((x) => x.productId === id)
        ? old.map((x) =>
            x.productId === id ? { ...x, quantity: Math.min(x.quantity + 1, 99) } : x
          )
        : [...old, { productId: id, quantity: 1 }]
    );
  return (
    <Context.Provider value={{ items, ready, setQuantity, add, clear: () => setItems([]) }}>
      {children}
    </Context.Provider>
  );
}
export function useCart() {
  const cart = useContext(Context);
  if (!cart) throw new Error('Cart provider missing');
  return cart;
}
