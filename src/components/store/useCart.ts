import { useEffect, useState } from "react";
import { addToCart, CART_KEY, loadCart, removeFromCart, setQuantity, type CartLine, type CartProduct } from "@/lib/cart";

export function useCart() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLines(loadCart(window.localStorage.getItem(CART_KEY)));
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) window.localStorage.setItem(CART_KEY, JSON.stringify(lines));
  }, [lines, ready]);
  return {
    lines,
    add: (p: CartProduct) => setLines((l) => addToCart(l, p)),
    set: (id: string, q: number) => setLines((l) => setQuantity(l, id, q)),
    remove: (id: string) => setLines((l) => removeFromCart(l, id)),
    clear: () => setLines([]),
  };
}
export type CartApi = ReturnType<typeof useCart>;
