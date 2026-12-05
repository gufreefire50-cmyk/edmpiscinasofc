import { describe, expect, it } from "vitest";
import { addToCart, canCheckout, cartTotal, confirmPaymentByStaff, markCustomerPaid, setQuantity, unitPrice, type Order } from "@/lib/cart";
import { isValidPixPayload, PIX_PAYLOAD } from "@/lib/pix";

const a = { id: "a", name: "Cloro", price: 10.1, promoPrice: null, stock: 3 };
const noPrice = { id: "b", name: "Bomba", price: null, promoPrice: null, stock: 5 };

describe("cart and PIX rules", () => {
  it("sums totals from registered prices", () => expect(cartTotal(setQuantity(addToCart([], a), "a", 3))).toBe(30.3));
  it("caps quantity at stock", () => expect(setQuantity(addToCart([], a), "a", 9)[0]?.quantity).toBe(3));
  it("treats missing or zero price as not configured", () => {
    expect(unitPrice(noPrice)).toBeNull();
    expect(unitPrice({ ...a, price: 0 })).toBeNull();
  });
  it("blocks checkout when any item lacks a price", () => {
    const lines = addToCart(addToCart([], a), noPrice);
    expect(cartTotal(lines)).toBeNull();
    expect(canCheckout(lines)).toBe(false);
  });
  it("does not add out-of-stock products", () => expect(addToCart([], { ...a, stock: 0 })).toHaveLength(0));
  it("'Já fiz o pagamento' only sets manual-confirmation status", () => {
    const o: Order = { id: "1", buyer: { name: "A", phone: "11999999999", notes: "" }, lines: [], total: 10, status: "Aguardando pagamento", createdAt: "" };
    expect(markCustomerPaid(o).status).toBe("Aguardando confirmação manual");
    expect(confirmPaymentByStaff(o).status).toBe("Pagamento confirmado");
  });
  it("rejects empty or truncated PIX payloads", () => {
    expect(isValidPixPayload(PIX_PAYLOAD)).toBe(false);
    expect(isValidPixPayload("00020126580014br.gov.bcb.pix0136")).toBe(false);
  });
});
