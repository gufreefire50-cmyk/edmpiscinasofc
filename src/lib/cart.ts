export type CartProduct = { id: string; name: string; price: number | null; promoPrice: number | null; stock: number; image?: string };
export type CartLine = { product: CartProduct; quantity: number };
export type OrderStatus = "Aguardando pagamento" | "Aguardando confirmação manual" | "Pagamento confirmado";
export type Order = { id: string; buyer: { name: string; phone: string; notes: string }; lines: CartLine[]; total: number; status: OrderStatus; createdAt: string };

export const CART_KEY = "edm-cart-v1";
export const ORDER_KEY = "edm-order-v1";

/** Preço válido = número finito > 0. Promo só vale se menor que o preço. Null = preço não configurado. */
export function unitPrice(p: CartProduct): number | null {
  const base = typeof p.price === "number" && Number.isFinite(p.price) && p.price > 0 ? p.price : null;
  if (base === null) return null;
  const promo = p.promoPrice;
  return typeof promo === "number" && Number.isFinite(promo) && promo > 0 && promo < base ? promo : base;
}

export function addToCart(lines: CartLine[], product: CartProduct): CartLine[] {
  if (product.stock <= 0) return lines;
  const found = lines.find((l) => l.product.id === product.id);
  if (found) return setQuantity(lines, product.id, found.quantity + 1);
  return [...lines, { product, quantity: 1 }];
}

export function setQuantity(lines: CartLine[], id: string, quantity: number): CartLine[] {
  return lines
    .map((l) => (l.product.id === id ? { ...l, quantity: Math.max(0, Math.min(l.product.stock, Math.floor(quantity))) } : l))
    .filter((l) => l.quantity > 0);
}

export const removeFromCart = (lines: CartLine[], id: string) => lines.filter((l) => l.product.id !== id);
export const itemCount = (lines: CartLine[]) => lines.reduce((s, l) => s + l.quantity, 0);

/** Total em centavos para evitar erro de ponto flutuante; null se algum item não tem preço. */
export function cartTotal(lines: CartLine[]): number | null {
  let cents = 0;
  for (const l of lines) {
    const u = unitPrice(l.product);
    if (u === null) return null;
    cents += Math.round(u * 100) * l.quantity;
  }
  return cents / 100;
}

export function canCheckout(lines: CartLine[]) {
  return lines.length > 0 && cartTotal(lines) !== null;
}

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Cliente informou pagamento: só muda para aguardando confirmação manual, nunca para confirmado. */
export function markCustomerPaid(order: Order): Order {
  return order.status === "Pagamento confirmado" ? order : { ...order, status: "Aguardando confirmação manual" };
}

/** Uso exclusivo da equipe EDM após conferir o PIX no banco. */
export function confirmPaymentByStaff(order: Order): Order {
  return { ...order, status: "Pagamento confirmado" };
}

export function receiptMessage(order: Order) {
  const items = order.lines.map((l) => `• ${l.quantity}x ${l.product.name}`).join("\n");
  return `Olá, EDM Piscinas! Fiz o pagamento via PIX do pedido ${order.id}.\n\nNome: ${order.buyer.name}\nWhatsApp: ${order.buyer.phone}\n\n${items}\n\nTotal: ${brl(order.total)}\nObservações: ${order.buyer.notes || "Nenhuma"}\n\nSegue o comprovante.`;
}

export function loadCart(raw: string | null): CartLine[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.filter((l) => l?.product?.id && l.quantity > 0) : [];
  } catch {
    return [];
  }
}
