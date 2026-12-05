import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search, ShoppingBag, ShoppingCart, Store } from "lucide-react";
import { CartCheckout } from "@/components/store/CartCheckout";
import { useCart } from "@/components/store/useCart";
import { brl, itemCount, unitPrice, type CartProduct } from "@/lib/cart";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  promo_price: number | null;
  stock: number;
  sku: string | null;
  active: boolean;
  image_url: string | null;
  categories?: { name?: string } | null;
};

const toCartProduct = (product: Product): CartProduct => ({
  id: product.id,
  name: product.name,
  price: Number(product.price),
  promoPrice: product.promo_price == null ? null : Number(product.promo_price),
  stock: Number(product.stock),
  image: product.image_url || undefined,
});

export const Route = createFileRoute("/catalogo")({ component: CatalogPage });

function CatalogPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todas");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const cart = useCart();
  const cartCount = itemCount(cart.lines);

  useEffect(() => {
    let active = true;
    async function loadProducts() {
      setLoading(true);
      const { data, error: loadError } = await supabase
        .from("products")
        .select("id,name,description,price,promo_price,stock,sku,active,image_url,categories(name)")
        .eq("active", true)
        .order("created_at", { ascending: false });
      if (!active) return;
      if (loadError) {
        setError("Não foi possível carregar os produtos agora. Tente novamente em instantes.");
        setProducts([]);
      } else {
        setProducts((data || []) as Product[]);
        setError("");
      }
      setLoading(false);
    }
    void loadProducts();
    return () => { active = false; };
  }, []);

  const categories = useMemo(
    () => ["Todas", ...Array.from(new Set(products.map((product) => product.categories?.name || "Geral"))).sort()],
    [products],
  );
  const visible = products.filter((product) => {
    const productCategory = product.categories?.name || "Geral";
    const matchesCategory = category === "Todas" || productCategory === category;
    const searchable = `${product.name} ${product.description || ""} ${product.sku || ""}`.toLowerCase();
    return matchesCategory && searchable.includes(query.toLowerCase());
  });

  function addToCart(product: Product) {
    cart.add(toCartProduct(product));
    setCartOpen(true);
  }

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b1b30]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4">
          <a href="/" className="flex items-center gap-2 text-sm text-slate-300 hover:text-white"><ArrowLeft size={18}/> Voltar ao site</a>
          <strong className="hidden tracking-wide sm:block">EDM <span className="text-sky-300">PISCINAS</span></strong>
          <button onClick={() => setCartOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-bold hover:bg-sky-400" aria-label={`Abrir carrinho com ${cartCount} itens`}>
            <ShoppingCart size={17}/> Carrinho ({cartCount})
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-8">
          <p className="text-xs uppercase tracking-[.25em] text-sky-300">Loja EDM Piscinas</p>
          <h1 className="mt-2 text-4xl font-bold">Catálogo de produtos</h1>
          <p className="mt-3 max-w-2xl text-slate-400">Confira os produtos disponíveis, adicione ao carrinho e finalize com Pix. Os preços e o estoque são atualizados a partir do catálogo da loja.</p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-2 text-xs text-sky-200"><Store size={15}/> Retirada somente na loja física · Sem entrega</div>
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-3 text-slate-500" size={18}/>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar produtos..." className="w-full rounded-lg border border-white/10 bg-[#0d2038] py-3 pl-10 pr-4 outline-none focus:border-sky-400"/>
          </div>
          <select value={category} onChange={(event) => setCategory(event.target.value)} className="rounded-lg border border-white/10 bg-[#0d2038] px-4 py-3 text-white">
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>

        {error && <div role="alert" className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/10 p-5 text-sm text-amber-100">{error}</div>}
        {loading && <p className="p-10 text-center text-slate-400">Carregando catálogo...</p>}
        {!loading && !error && !visible.length && <div className="rounded-xl border border-white/10 bg-[#0d2038] p-10 text-center text-slate-400">Nenhum produto encontrado nesta categoria.</div>}

        {!loading && !error && visible.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((product) => {
              const cartProduct = toCartProduct(product);
              const currentPrice = unitPrice(cartProduct);
              const hasPromo = currentPrice !== null && currentPrice < Number(product.price);
              return (
                <article key={product.id} className="overflow-hidden rounded-xl border border-white/10 bg-[#0d2038]">
                  {product.image_url ? <img src={product.image_url} alt={product.name} className="h-48 w-full object-cover" loading="lazy"/> : <div className="flex h-40 items-center justify-center bg-[#102944] text-sky-300"><ShoppingBag size={36}/></div>}
                  <div className="p-4">
                    <small className="text-xs text-sky-300">{product.categories?.name || "Geral"}</small>
                    <h2 className="mt-1 font-semibold">{product.name}</h2>
                    <p className="mt-2 min-h-10 text-xs leading-5 text-slate-400">{product.description || "Produto disponível na loja EDM Piscinas."}</p>
                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div>
                        {currentPrice === null ? <strong className="text-lg text-amber-300">Consultar preço</strong> : <strong className="text-lg">{brl(currentPrice)}</strong>}
                        {hasPromo && <small className="ml-2 text-slate-500 line-through">{brl(Number(product.price))}</small>}
                        <small className="block text-slate-500">{product.stock > 0 ? `${product.stock} disponíveis` : "Indisponível"}</small>
                      </div>
                      <button disabled={product.stock <= 0 || currentPrice === null} onClick={() => addToCart(product)} className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40">Adicionar</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <CartCheckout cart={cart} open={cartOpen} onClose={() => setCartOpen(false)}/>
    </main>
  );
}
