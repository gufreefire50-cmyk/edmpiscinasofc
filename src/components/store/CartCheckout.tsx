import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { AlertTriangle, ArrowLeft, Check, Copy, Minus, Plus, ShoppingBag, Trash2, X, MessageCircle, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl, canCheckout, cartTotal, itemCount, markCustomerPaid, ORDER_KEY, receiptMessage, unitPrice, type Order } from "@/lib/cart";
import { buildPixPayload, isValidPixPayload, PIX_RECEIVER_NAME } from "@/lib/pix";
import { supabase } from "@/lib/supabase";
import { whatsappUrl } from "@/lib/edm";
import type { CartApi } from "./useCart";

type Step = "cart" | "checkout" | "pix";

export function CartCheckout({ cart, open, onClose }: { cart: CartApi; open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<Step>("cart");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const total = cartTotal(cart.lines);
  const missingPrice = cart.lines.some((l) => unitPrice(l.product) === null);

  useEffect(() => {
    if (!open) return;
    const saved = window.localStorage.getItem(ORDER_KEY);
    if (saved && step === "cart") {
      try { const o = JSON.parse(saved) as Order; setOrder(o); setStep("pix"); } catch { /* ignora */ }
    }
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => { if (order) window.localStorage.setItem(ORDER_KEY, JSON.stringify(order)); }, [order]);

  if (!open) return null;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const name = String(d.get("name") ?? "").trim();
    const phone = String(d.get("phone") ?? "").trim();
    const notes = String(d.get("notes") ?? "").trim();
    if (name.length < 2) return setError("Informe seu nome.");
    if (phone.replace(/\\D/g, "").length < 10) return setError("Informe um WhatsApp válido com DDD.");
    const t = cartTotal(cart.lines);
    if (t === null || !cart.lines.length) return setError("Há itens sem preço configurado. Não é possível finalizar.");
    if (!isValidPixPayload(buildPixPayload(t))) return setError("O código Pix não passou na validação. Nenhum pagamento foi iniciado.");
    setError("");
    const items = cart.lines.map((line) => ({
      product_id: line.product.id,
      name: line.product.name,
      quantity: line.quantity,
      price: unitPrice(line.product),
    }));
    const { data, error: orderError } = await supabase
      .from("website_orders")
      .insert({
        customer_name: name,
        whatsapp: phone,
        items,
        total: t,
        notes: [notes, "Pedido para retirada na loja. Pagamento Pix aguardando conferência."].filter(Boolean).join(" | "),
        status: "new",
      })
      .select("id")
      .single();
    // Se o banco estiver indisponível ou a tabela/RLS recusar o insert,
    // não bloqueie a exibição do PIX. O pedido fica salvo neste aparelho e
    // o cliente é direcionado a enviar os dados/comprovante pelo WhatsApp.
    const savedInDatabase = !orderError && !!data?.id;
    const orderId = savedInDatabase
      ? data.id
      : "LOCAL-" + Date.now().toString(36).toUpperCase();
    const orderNotes = savedInDatabase
      ? notes
      : [notes, "ATENÇÃO: pedido não foi salvo automaticamente no sistema; cliente deve enviar os dados pelo WhatsApp."].filter(Boolean).join(" | ");
    setOrder({
      id: orderId,
      buyer: { name, phone, notes: orderNotes },
      lines: cart.lines,
      total: t,
      status: savedInDatabase ? "Aguardando pagamento" : "Aguardando confirmação manual",
      createdAt: new Date().toISOString()
    });
    cart.clear();
    setError("");
    setStep("pix");
  }

  function finishOrder() {
    window.localStorage.removeItem(ORDER_KEY);
    setOrder(null);
    setStep("cart");
    onClose();
  }

  if (step === "pix" && order) return <PixScreen order={order} onPaid={() => setOrder(markCustomerPaid(order))} onClose={onClose} onFinish={finishOrder} />;

  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-background/80 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={step === "cart" ? "Carrinho" : "Finalizar compra"} onClick={onClose}>
      <div className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-card p-5 text-card-foreground shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {step === "checkout" && <Button variant="ghost" size="icon" aria-label="Voltar ao carrinho" onClick={() => setStep("cart")}><ArrowLeft /></Button>}
            <h2 className="text-lg font-bold">{step === "cart" ? `Seu carrinho (${itemCount(cart.lines)})` : "Finalizar compra"}</h2>
          </div>
          <Button variant="ghost" size="icon" aria-label="Fechar" onClick={onClose}><X /></Button>
        </div>

        {!cart.lines.length ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <ShoppingBag className="size-10" /><p>Seu carrinho está vazio.</p>
            <Button variant="glass" onClick={onClose}>Ver produtos</Button>
          </div>
        ) : (
          <>
            <ul className="space-y-3">
              {cart.lines.map((l) => {
                const u = unitPrice(l.product);
                return (
                  <li key={l.product.id} className="rounded-lg border border-border p-3">
                    <div className="flex justify-between gap-2">
                      <strong className="text-sm">{l.product.name}</strong>
                      {step === "cart" && <button className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${l.product.name}`} onClick={() => cart.remove(l.product.id)}><Trash2 className="size-4" /></button>}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm">
                      {u === null ? <span className="flex items-center gap-1 text-destructive"><AlertTriangle className="size-4" />Preço a configurar</span> : <span className="text-muted-foreground">{brl(u)} · {brl(u * l.quantity)}</span>}
                      {step === "cart" ? (
                        <div className="flex items-center gap-2">
                          <Button variant="glass" size="icon" className="size-7" aria-label="Diminuir quantidade" onClick={() => cart.set(l.product.id, l.quantity - 1)}><Minus /></Button>
                          <span aria-live="polite" className="w-6 text-center">{l.quantity}</span>
                          <Button variant="glass" size="icon" className="size-7" aria-label="Aumentar quantidade" disabled={l.quantity >= l.product.stock} onClick={() => cart.set(l.product.id, l.quantity + 1)}><Plus /></Button>
                        </div>
                      ) : <span>{l.quantity}x</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="my-5 flex justify-between border-t border-border pt-4">
              <span className="text-muted-foreground">Total</span>
              <strong className="text-xl">{total === null ? "—" : brl(total)}</strong>
            </div>
            <p className="mb-4 text-xs text-muted-foreground">Frete não incluído. Retirada ou entrega combinadas com a EDM pelo WhatsApp.</p>
            {missingPrice && <p role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">Um ou mais itens estão sem preço configurado pela loja. Remova-os ou consulte a EDM pelo WhatsApp para finalizar.</p>}
            {step === "cart" ? (
              <Button variant="hero" disabled={!canCheckout(cart.lines)} onClick={() => setStep("checkout")}>Continuar para pagamento</Button>
            ) : (
              <form onSubmit={submit} className="space-y-3" noValidate>
                <label className="block text-sm">Nome<input name="name" required autoComplete="name" className="mt-1 w-full rounded-md border border-border bg-background p-3" /></label>
                <label className="block text-sm">WhatsApp com DDD<input name="phone" required inputMode="tel" autoComplete="tel" className="mt-1 w-full rounded-md border border-border bg-background p-3" /></label>
                <label className="block text-sm">Observações / entrega (opcional)<textarea name="notes" rows={3} className="mt-1 w-full rounded-md border border-border bg-background p-3" /></label>
                <fieldset className="rounded-md border border-primary p-3 text-sm"><legend className="px-1">Forma de pagamento</legend><label className="flex items-center gap-2"><input type="radio" name="method" value="pix" defaultChecked /> PIX</label></fieldset>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" variant="hero" className="w-full" disabled={!canCheckout(cart.lines)}>Continuar com PIX</Button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PixScreen({ order, onPaid, onClose, onFinish }: { order: Order; onPaid: () => void | Promise<void>; onClose: () => void; onFinish: () => void }) {
  const payload = buildPixPayload(order.total);
  const valid = isValidPixPayload(payload);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (valid) void QRCode.toDataURL(payload, { width: 260, margin: 1 }).then(setQr); }, [valid]);
  async function copy() {
    try { await navigator.clipboard.writeText(payload); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
  }
  const waiting = order.status === "Aguardando confirmação manual";
  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-background text-foreground" role="dialog" aria-modal="true" aria-label="Pagamento PIX">
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-5 px-5 py-8">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[.25em] text-primary">Pagamento PIX</p>
          <Button variant="ghost" size="icon" aria-label="Fechar pagamento" onClick={onClose}><X /></Button>
        </div>
        <div className="text-center">
          <h2 className="text-2xl font-bold">{PIX_RECEIVER_NAME}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Pedido #{order.id.slice(0, 8).toUpperCase()}</p>
          <p className="mt-4 text-4xl font-extrabold">{brl(order.total)}</p>
        </div>
        {valid ? (
          <>
            {qr && <img src={qr} alt="QR Code PIX da EDM Piscinas" className="mx-auto rounded-lg bg-white p-3" width={260} height={260} />}
            <label className="text-sm">Código PIX copia e cola<textarea readOnly value={payload} rows={4} className="mt-1 w-full break-all rounded-md border border-border bg-card p-3 text-xs" /></label>
            <Button variant="glass" onClick={copy}>{copied ? <><Check /> Código copiado</> : <><Copy /> Copiar código</>}</Button>
            <p className="text-xs text-muted-foreground">Confira o recebedor {PIX_RECEIVER_NAME} e o valor exato de {brl(order.total)} no aplicativo do seu banco antes de confirmar.</p>
          </>
        ) : (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" /> PIX ainda não configurado</p>
            <p className="mt-2">A loja ainda não cadastrou o código PIX. Não faça pagamento por esta tela; fale com a EDM pelo WhatsApp para receber os dados de pagamento.</p>
          </div>
        )}
        {order.status === "Pagamento confirmado" ? (
          <div className="rounded-lg border border-primary p-4 text-center"><p className="flex items-center justify-center gap-2 font-bold"><Check /> Pagamento confirmado</p><Button variant="hero" className="mt-3" onClick={onFinish}>Concluir</Button></div>
        ) : waiting ? (
          <div className="rounded-lg border border-border bg-card p-4 text-sm" role="status">
            <p className="flex items-center gap-2 font-semibold"><Clock3 className="size-4" /> Aguardando confirmação manual</p>
            <p className="mt-2 text-muted-foreground">O clique não confirma o pagamento. Envie o comprovante pelo WhatsApp da EDM (11) 96135-0125. A equipe confere o recebimento no banco e atualiza o pedido.</p>
            <Button variant="whatsapp" className="mt-3 w-full" asChild><a href={whatsappUrl(receiptMessage(order))} target="_blank" rel="noopener noreferrer"><MessageCircle /> Enviar comprovante</a></Button>
            <button className="mt-3 w-full text-xs text-muted-foreground underline" onClick={onFinish}>Fechar pedido nesta tela</button>
          </div>
        ) : (
          <Button variant="hero" onClick={onPaid} disabled={!valid}>Já fiz o pagamento</Button>
        )}
      </div>
    </div>
  );
}
