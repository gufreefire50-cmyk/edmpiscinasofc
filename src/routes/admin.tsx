import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

export const Route = createFileRoute("/admin")({ component: AdminPage });

const SUPABASE_URL = "https://ittpqrisgxjmpfauozcr.supabase.co";
const SUPABASE_KEY = "sb_publishable_K4nLu7bFjpOslIVFDZS6Qg_prIfITZ2";
const ALLOWED_EMAILS = ["gufreefire50@gmail.com", "edm.piscinas@gmail.com"];

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  promo_price: number | null;
  stock: number;
  image_url: string | null;
  active: boolean;
};

type Session = { access_token: string; user: { email?: string } };

async function api(path: string, init: RequestInit = {}, token?: string) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.msg || body?.message || body?.error_description || "Não foi possível concluir a operação.");
  return body;
}

function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("gufreefire50@gmail.com");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "recover">("login");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ name: "", description: "", price: "", promo_price: "", stock: "0", image_url: "" });

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hash.get("access_token");
    if (accessToken && hash.get("type") === "recovery") {
      setSession({ access_token: accessToken, user: { email: email } });
      setMessage("Link de recuperação validado. Defina sua nova senha abaixo.");
      setMode("login");
      window.history.replaceState({}, "", window.location.pathname);
    } else {
      const saved = localStorage.getItem("edm_admin_session");
      if (saved) {
        try { setSession(JSON.parse(saved)); } catch { localStorage.removeItem("edm_admin_session"); }
      }
    }
  }, []);

  useEffect(() => {
    if (session?.access_token) {
      const currentEmail = (session.user.email || "").toLowerCase();
      if (currentEmail && !ALLOWED_EMAILS.includes(currentEmail)) {
        signOut();
        setError("Este e-mail não está autorizado para administrar a EDM Piscinas.");
        return;
      }
      loadProducts(session.access_token);
    }
  }, [session]);

  async function loadProducts(token: string) {
    try {
      const rows = await api("/rest/v1/products?select=id,name,description,price,promo_price,stock,image_url,active&order=name.asc", {}, token);
      setProducts(rows || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao carregar produtos."); }
  }

  function signOut() {
    localStorage.removeItem("edm_admin_session");
    setSession(null);
    setProducts([]);
    setPassword("");
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const normalized = email.trim().toLowerCase();
      if (!ALLOWED_EMAILS.includes(normalized)) throw new Error("Este e-mail não está autorizado.");
      if (mode === "recover") {
        await api("/auth/v1/recover?redirect_to=" + encodeURIComponent(window.location.origin + "/admin"), { method: "POST", body: JSON.stringify({ email: normalized }) });
        setMessage("Enviamos um link para redefinir a senha. Confira sua caixa de entrada e o spam.");
      } else if (session?.access_token && window.location.hash === "") {
        await api("/auth/v1/user", { method: "PUT", body: JSON.stringify({ password }) }, session.access_token);
        setMessage("Senha atualizada. Entre com sua nova senha.");
        signOut();
      } else {
        const data = await api("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: normalized, password }) });
        const next = { access_token: data.access_token, user: data.user };
        if (!ALLOWED_EMAILS.includes((data.user?.email || "").toLowerCase())) throw new Error("Este e-mail não está autorizado.");
        localStorage.setItem("edm_admin_session", JSON.stringify(next));
        setSession(next);
        setMessage("Acesso autorizado.");
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Falha na autenticação."); }
    finally { setBusy(false); }
  }

  function startNew() {
    setEditing(null);
    setForm({ name: "", description: "", price: "", promo_price: "", stock: "0", image_url: "" });
    setMessage(""); setError("");
  }

  function editProduct(product: Product) {
    setEditing(product);
    setForm({
      name: product.name, description: product.description || "", price: String(product.price),
      promo_price: product.promo_price == null ? "" : String(product.promo_price),
      stock: String(product.stock ?? 0), image_url: product.image_url || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    setBusy(true); setError(""); setMessage("");
    const payload = {
      name: form.name.trim(), description: form.description.trim() || null,
      price: Number(form.price), promo_price: form.promo_price ? Number(form.promo_price) : null,
      stock: Number(form.stock || 0), image_url: form.image_url.trim() || null, active: true,
    };
    try {
      if (!payload.name || !Number.isFinite(payload.price) || payload.price < 0) throw new Error("Informe o nome e um preço válido.");
      if (editing) {
        await api(`/rest/v1/products?id=eq.${encodeURIComponent(editing.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(payload) }, session.access_token);
        setMessage("Produto atualizado.");
      } else {
        await api("/rest/v1/products", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(payload) }, session.access_token);
        setMessage("Produto cadastrado.");
      }
      startNew();
      await loadProducts(session.access_token);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível salvar o produto."); }
    finally { setBusy(false); }
  }

  async function deleteProduct(product: Product) {
    if (!session || !window.confirm(`Excluir "${product.name}"?`)) return;
    setError(""); setMessage("");
    try {
      await api(`/rest/v1/products?id=eq.${encodeURIComponent(product.id)}`, { method: "DELETE" }, session.access_token);
      setMessage("Produto excluído.");
      await loadProducts(session.access_token);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível excluir."); }
  }

  const inputClass = "w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-400";
  const labelClass = "mb-2 block text-sm text-slate-300";

  if (!session || !ALLOWED_EMAILS.includes((session.user.email || "").toLowerCase())) {
    return <main className="flex min-h-screen items-center justify-center bg-[#071426] px-4 py-10 text-white">
      <section className="w-full max-w-lg rounded-3xl border border-slate-700 bg-[#11233d] p-7 shadow-2xl sm:p-10">
        <div className="mb-6 text-center"><div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-sky-900 text-3xl">✓</div>
          <p className="mb-2 text-sky-300">EDM PISCINAS</p><h1 className="text-3xl font-bold">Acesso administrativo</h1>
          <p className="mt-3 text-slate-400">{mode === "recover" ? "Receba um link para criar ou redefinir sua senha." : "Entre com seu e-mail autorizado."}</p>
        </div>
        <form onSubmit={submitAuth} className="space-y-5">
          <div><label className={labelClass}>E-mail autorizado</label><input className={inputClass} type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></div>
          {mode === "login" && <div><label className={labelClass}>{session ? "Nova senha" : "Senha"}</label><input className={inputClass} type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete="current-password" /></div>}
          {error && <p className="text-sm text-rose-300">{error}</p>}{message && <p className="text-sm text-emerald-300">{message}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-sky-500 px-5 py-4 font-bold text-white disabled:opacity-50">{busy ? "Aguarde..." : mode === "recover" ? "Enviar link de recuperação" : session ? "Salvar nova senha" : "Entrar no painel"}</button>
        </form>
        <button onClick={() => { setMode(mode === "login" ? "recover" : "login"); setError(""); setMessage(""); }} className="mt-6 w-full text-center text-sky-300">{mode === "login" ? "Primeiro acesso? Criar ou redefinir senha" : "Voltar para entrar"}</button>
        <a href="/" className="mt-8 block text-center text-sm text-slate-400">← Voltar ao site</a>
      </section>
    </main>;
  }

  return <main className="min-h-screen bg-[#071426] px-4 py-8 text-white sm:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sky-300">EDM PISCINAS</p><h1 className="text-3xl font-bold">Painel administrativo</h1><p className="mt-1 text-sm text-slate-400">{session.user.email}</p></div><button onClick={signOut} className="rounded-xl border border-slate-600 px-4 py-2">Sair</button></header>
      {error && <p className="mb-4 rounded-xl bg-rose-950 p-3 text-rose-200">{error}</p>}{message && <p className="mb-4 rounded-xl bg-emerald-950 p-3 text-emerald-200">{message}</p>}
      <section className="mb-8 rounded-2xl border border-slate-700 bg-[#11233d] p-5 sm:p-7">
        <h2 className="mb-5 text-xl font-semibold">{editing ? "Editar produto" : "Adicionar produto"}</h2>
        <form onSubmit={saveProduct} className="grid gap-4 sm:grid-cols-2">
          <div><label className={labelClass}>Nome do produto</label><input className={inputClass} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required /></div>
          <div><label className={labelClass}>Preço (R$)</label><input className={inputClass} type="number" min="0" step="0.01" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} required /></div>
          <div><label className={labelClass}>Preço promocional (opcional)</label><input className={inputClass} type="number" min="0" step="0.01" value={form.promo_price} onChange={e=>setForm({...form,promo_price:e.target.value})} /></div>
          <div><label className={labelClass}>Estoque</label><input className={inputClass} type="number" min="0" step="1" value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})} /></div>
          <div className="sm:col-span-2"><label className={labelClass}>URL da imagem</label><input className={inputClass} type="url" value={form.image_url} onChange={e=>setForm({...form,image_url:e.target.value})} placeholder="https://..." /></div>
          <div className="sm:col-span-2"><label className={labelClass}>Descrição</label><textarea className={inputClass} rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} /></div>
          <div className="flex flex-wrap gap-3 sm:col-span-2"><button disabled={busy} className="rounded-xl bg-sky-500 px-6 py-3 font-bold disabled:opacity-50">{busy ? "Salvando..." : editing ? "Salvar alterações" : "Cadastrar produto"}</button>{editing && <button type="button" onClick={startNew} className="rounded-xl border border-slate-600 px-5 py-3">Cancelar</button>}</div>
        </form>
      </section>
      <section className="rounded-2xl border border-slate-700 bg-[#11233d] p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-semibold">Produtos cadastrados</h2><button onClick={()=>session && loadProducts(session.access_token)} className="text-sm text-sky-300">Atualizar</button></div>
        {products.length === 0 ? <p className="text-slate-400">Nenhum produto cadastrado ainda.</p> : <div className="space-y-3">{products.map(product=><article key={product.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700 p-4">
          <div className="min-w-0"><h3 className="font-semibold">{product.name}</h3><p className="text-sm text-slate-400">R$ {Number(product.promo_price ?? product.price).toFixed(2).replace(".",",")} · Estoque: {product.stock ?? 0}</p></div>
          <div className="flex gap-2"><button onClick={()=>editProduct(product)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm">Editar</button><button onClick={()=>deleteProduct(product)} className="rounded-lg border border-rose-900 px-3 py-2 text-sm text-rose-300">Excluir</button></div>
        </article>)}</div>}
      </section>
    </div>
  </main>;
}
