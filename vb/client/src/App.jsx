import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const CATS = ["Poetry", "Fiction", "History", "Science", "Religion", "Biography", "Technology", "Children"];
const HUES = { Poetry: 310, Fiction: 215, History: 20, Science: 180, Religion: 140, Biography: 350, Technology: 235, Children: 38 };
const rs = (n) => "Rs. " + Number(n || 0).toLocaleString("en-US");

async function api(path, { method = "GET", body, token } = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running on port 5000?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error || "Request failed") + (data.details ? " — " + JSON.stringify(data.details) : ""));
  return data;
}

const Cover = ({ b }) => (
  <div className="cover" style={{ "--h": HUES[b.category] ?? 90 }}>
    <span className="cat">{b.category}</span>
    <strong>{b.title}</strong>
    <em>{b.author}</em>
  </div>
);

function useBooks(params, tick = 0) {
  const [r, setR] = useState({ data: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(params);
  useEffect(() => {
    let on = true;
    setLoading(true);
    api("/books?" + new URLSearchParams(Object.entries(params).filter(([, v]) => v)))
      .then((d) => on && setR(d))
      .catch(() => {})
      .finally(() => on && setLoading(false));
    return () => { on = false; };
  }, [key, tick]);
  return [r, loading];
}

const Pager = ({ page, pages, set }) =>
  pages > 1 && (
    <div className="pager">
      <button className="btn ghost sm" disabled={page <= 1} onClick={() => set(page - 1)}>← Prev</button>
      <span>Page {page} of {pages}</span>
      <button className="btn ghost sm" disabled={page >= pages} onClick={() => set(page + 1)}>Next →</button>
    </div>
  );

const Stock = ({ n }) =>
  n === 0 ? <span className="badge r">Sold out</span> : n <= 5 ? <span className="badge">Only {n} left</span> : <span className="badge g">In stock</span>;

/* ---------- Login / Register ---------- */
function Auth({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "", confirm: "" });
  const [touched, setTouched] = useState({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reg = mode === "register";
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  // Only basic checks here. Name/email/password format is enforced by MongoDB.
  const errors = {};
  if (reg && !f.name.trim()) errors.name = "Name is required";
  if (!f.email.trim()) errors.email = "Email is required";
  if (f.password.length < 6) errors.password = "Password must be at least 6 characters";
  if (reg && f.confirm !== f.password) errors.confirm = "Passwords do not match";

  function switchMode() {
    setMode(reg ? "login" : "register");
    setTouched({});
    setErr("");
  }

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setTouched({ name: true, email: true, password: true, confirm: true });
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const body = reg
        ? { name: f.name.trim(), email: f.email.trim(), password: f.password }
        : { email: f.email.trim(), password: f.password };
      onLogin(await api("/auth/" + mode, { method: "POST", body }));
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  }

  const field = (k, label, type = "text") => (
    <label>
      {label}
      {type === "password" ? (
        <div className="pw">
          <input
            type={show ? "text" : "password"}
            value={f[k]}
            className={touched[k] && errors[k] ? "bad" : ""}
            onChange={set(k)}
            onBlur={() => setTouched({ ...touched, [k]: true })}
          />
          <button type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
        </div>
      ) : (
        <input
          type={type}
          value={f[k]}
          className={touched[k] && errors[k] ? "bad" : ""}
          onChange={set(k)}
          onBlur={() => setTouched({ ...touched, [k]: true })}
        />
      )}
      {touched[k] && errors[k] && <span className="err">{errors[k]}</span>}
    </label>
  );

  return (
    <div className="auth">
      <div className="side">
        <div className="logo" style={{ color: "#fff" }}>Parchment<span> House</span></div>
        <h1>Find your next favourite read.</h1>
        <p>Thousands of titles, ...</p>
      </div>
      <form onSubmit={submit} noValidate>
        <h2>{reg ? "Create your account" : "Welcome back"}</h2>
        {reg && field("name", "Name")}
        {field("email", "Email", "email")}
        {field("password", "Password", "password")}
        {reg && field("confirm", "Confirm password", "password")}
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? "Please wait…" : reg ? "Register" : "Sign in"}</button>
        <button type="button" className="btn ghost" onClick={switchMode}>
          {reg ? "Already registered? Sign in" : "New here? Create an account"}
        </button>
        <div className="demo">
          <button type="button" className="chip" onClick={() => { setMode("login"); setF({ ...f, email: "admin@bookstore.com", password: "admin123" }); }}>Demo admin</button>
          <button type="button" className="chip" onClick={() => { setMode("login"); setF({ ...f, email: "user@bookstore.com", password: "user123" }); }}>Demo user</button>
        </div>
      </form>
    </div>
  );
}
/* ---------- Shop ---------- */
function Shop({ addToCart }) {
  const [f, setF] = useState({ category: "", author: "", minPrice: "", maxPrice: "" });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [r, loading] = useBooks({ page, limit: 12, ...f });
  const upd = (k, v) => { setPage(1); setF({ ...f, [k]: v }); };
  const blurSet = (k) => ({ defaultValue: f[k], onBlur: (e) => upd(k, e.target.value.trim()), onKeyDown: (e) => e.key === "Enter" && e.target.blur() });

  async function search(e) {
    e.preventDefault();
    if (!q.trim()) return setAi(null);
    setBusy(true); setErr("");
    try { setAi(await api("/ai/search", { method: "POST", body: { query: q } })); } catch (x) { setErr(x.message); }
    setBusy(false);
  }
  const list = ai ? ai.data : r.data;

  return (
    <>
      <div className="hero">
        <h1>What are you in the mood to read?</h1>
        <p>Try “books by Iqbal after 2010 under 500” — our AI turns it into a smart search.</p>
        <form className="search" onSubmit={search}>
          <input placeholder="Describe the book you want…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn gold" disabled={busy}>{busy ? "Thinking…" : "✨ Search"}</button>
        </form>
      </div>
      {err && <p className="err">{err}</p>}
      {ai ? (
        <div className="row" style={{ marginBottom: 16 }}>
          <span><span className="badge g">{ai.mode === "ai" ? "AI search" : "Keyword fallback"}</span> &nbsp;{ai.count} result(s) for “{q}”</span>
          <button className="btn ghost sm" onClick={() => { setAi(null); setQ(""); }}>Clear search</button>
        </div>
      ) : (
        <>
          <div className="chips">
            {["", ...CATS].map((c) => <button key={c} className={"chip" + (f.category === c ? " on" : "")} onClick={() => upd("category", c)}>{c || "All"}</button>)}
          </div>
          <div className="filters">
            <input placeholder="Author (exact name)" {...blurSet("author")} />
            <input type="number" placeholder="Min price" {...blurSet("minPrice")} />
            <input type="number" placeholder="Max price" {...blurSet("maxPrice")} />
          </div>
          <p className="sub" style={{ marginBottom: 14 }}>{r.total.toLocaleString()} books</p>
        </>
      )}
      <div className="grid">
        {loading && !ai ? Array.from({ length: 8 }, (_, i) => <div key={i} className="skel" />) : list.map((b) => (
          <div className="book" key={b._id}>
            <Cover b={b} />
            <h3>{b.title}</h3>
            <div className="sub" style={{ margin: 0 }}>{b.author}</div>
            <div className="row"><span className="price">{rs(b.price)}</span><Stock n={b.stock} /></div>
            <button className="btn sm" disabled={b.stock === 0} onClick={() => addToCart(b)}>Add to cart</button>
          </div>
        ))}
      </div>
      {!loading && list.length === 0 && <div className="empty"><h3>No books found</h3>Try different filters or another search.</div>}
      {!ai && <Pager page={page} pages={r.totalPages} set={setPage} />}
    </>
  );
}

/* ---------- Cart ---------- */
function Cart({ cart, setCart, auth, close, go }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [step, setStep] = useState(false);
  const [d, setD] = useState({ name: "", phone: "", address: "", city: "" });
  const [tried, setTried] = useState(false);
  const errors = {};
  if (d.name.trim().length < 3) errors.name = "Enter your full name";
  if (!/^(\+92|0)3\d{9}$/.test(d.phone.replace(/[\s-]/g, ""))) errors.phone = "Enter a number like 03001234567";
  if (d.address.trim().length < 10) errors.address = "Enter your full address";
  if (d.city.trim().length < 2) errors.city = "Enter your city";
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const setQty = (id, d) => setCart(cart.map((i) => (i._id === id ? { ...i, qty: Math.max(1, Math.min(i.stock, i.qty + d)) } : i)));
  async function checkout() {
    setTried(true);
    if (Object.keys(errors).length) return;
    setBusy(true); setMsg(null);
    try {
          const res = await api("/orders", { method: "POST", token: auth.token, body: { delivery: d, items: cart.map((i) => ({ bookId: i._id, qty: i.qty })) } });
          setCart([]); setStep(false); setTried(false); setMsg({ ok: "Order placed! Reference #" + String(res.orderId).slice(-6).toUpperCase() });
    } catch (e) { setMsg({ err: e.message + " (nothing was charged)" }); }
    setBusy(false);
  }
  return (
    <>
      <div className="drawer-bg" onClick={close} />
      <aside className="drawer">
        <div className="row"><h2>Your cart</h2><button className="btn ghost sm" onClick={close}>Close</button></div>
        <div className="items">
          {cart.length === 0 && !msg && <div className="empty">Your cart is empty.</div>}
          {cart.map((i) => (
            <div className="item" key={i._id}>
              <Cover b={i} />
              <div>
                <b style={{ fontSize: ".9rem" }}>{i.title}</b>
                <div className="sub">{rs(i.price)}</div>
                <div className="qty"><button onClick={() => setQty(i._id, -1)}>−</button>{i.qty}<button onClick={() => setQty(i._id, 1)}>+</button></div>
              </div>
              <button className="btn ghost sm" onClick={() => setCart(cart.filter((x) => x._id !== i._id))}>✕</button>
            </div>
          ))}
          {msg?.ok && <div className="card"><p className="okm">{msg.ok}</p><button className="btn sm" onClick={() => { close(); go("orders"); }}>View my orders</button></div>}
                    {step && cart.length > 0 && (
            <div style={{ display: "grid", gap: 12 }}>
              <h3>Delivery details</h3>
              {["name", "phone", "address", "city"].map((k) => (
                <input key={k} placeholder={k} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} />
              ))}
              {tried && Object.values(errors).map((x) => <span className="err" key={x}>{x}</span>)}
            </div>
          )}
          {msg?.err && <p className="err">{msg.err}</p>}
        </div>
        {cart.length > 0 && (
          <>
            <div className="row"><span>Total</span><h2>{rs(total)}</h2></div>
            <button className="btn" disabled={busy} onClick={step ? checkout : () => setStep(true)}>{busy ? "Placing order…" : step ? "Place order" : "Checkout"}</button>
          </>
        )}
      </aside>
    </>
  );
}

/* ---------- Orders ---------- */
function Orders({ auth, go }) {
  const [all, setAll] = useState(false);
  const [orders, setOrders] = useState(null);
  useEffect(() => { setOrders(null); api(all ? "/orders" : "/orders/my", { token: auth.token }).then(setOrders).catch(() => setOrders([])); }, [all]);
  return (
    <>
      <div className="head">
        <div><h2>{all ? "All orders" : "My orders"}</h2><p className="sub">Your purchase history</p></div>
        {auth.user.role === "admin" && <button className="btn ghost sm" onClick={() => setAll(!all)}>{all ? "Show mine" : "Show all orders (admin)"}</button>}
      </div>
      {orders && orders.length === 0 && <div className="empty card"><h3>No orders yet</h3><button className="btn" style={{ marginTop: 12 }} onClick={() => go("shop")}>Browse books</button></div>}
      <div style={{ display: "grid", gap: 14 }}>
        {(orders || []).map((o) => (
          <div className="card" key={o._id}>
            <div className="row"><b>#{o._id.slice(-6).toUpperCase()}</b><span className="sub">{new Date(o.createdAt).toLocaleString()}</span></div>
            {o.items.map((i, k) => <div className="row" key={k} style={{ padding: "6px 0" }}><span>{i.title} × {i.qty}</span><span>{rs(i.price * i.qty)}</span></div>)}
            <div className="row" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}><span>Total</span><b className="price">{rs(o.total)}</b></div>
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- Admin: manage books ---------- */
function whyRejected(msg) {
  const fields = new Set();
  for (const m of msg.matchAll(/"propertyName":"(\w+)"/g)) fields.add(m[1]);
  for (const m of msg.matchAll(/"missingProperties":\[([^\]]*)\]/g))
    m[1].replace(/"/g, "").split(",").filter(Boolean).forEach((n) => fields.add(n));
  const list = [...fields];
  return list.length
    ? { fields: list, text: "MongoDB validation failed for: " + list.join(", ") }
    : { fields: [], text: msg };
}

function Manage({ auth, toast }) {
  const empty = { title: "", author: "", category: "Fiction", year: "", price: "", stock: "" };
  const [form, setForm] = useState(empty);
  const [err, setErr] = useState("");
  const [bad, setBad] = useState([]);
  const [page, setPage] = useState(1);
  const [cat, setCat] = useState("");
  const [tick, setTick] = useState(0);
  const [r] = useBooks({ page, limit: 10, category: cat }, tick);
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setBad(bad.filter((b) => b !== k)); };
  const cls = (k) => (bad.includes(k) ? "bad" : "");

  async function add(e) {
    e.preventDefault(); setErr(""); setBad([]);
    const missing = ["title", "author", "price", "stock"].filter((k) => !String(form[k]).trim());
    if (missing.length) { setBad(missing); return setErr("Please fill in: " + missing.join(", ")); }
    try {
      const body = { ...form, title: form.title.trim(), author: form.author.trim(), price: Number(form.price), stock: Number(form.stock) };
      await api("/books", { method: "POST", token: auth.token, body });
      toast("Book added"); setForm(empty); setTick(tick + 1);
    } catch (x) {
      const w = whyRejected(x.message);
      setBad(w.fields); setErr(w.text);
    }
  }
  async function del(b) {
    if (!confirm(`Delete “${b.title}”?`)) return;
    try { await api("/books/" + b._id, { method: "DELETE", token: auth.token }); toast("Book deleted"); setTick(tick + 1); } catch (x) { toast(x.message, true); }
  }
  async function restock(b) {
    const v = prompt("New stock for “" + b.title + "”", b.stock);
    if (v === null) return;
    try { await api("/books/" + b._id, { method: "PUT", token: auth.token, body: { stock: Number(v) } }); toast("Stock updated"); setTick(tick + 1); } catch (x) { toast(whyRejected(x.message).text, true); }
  }
  return (
    <>
      <div className="head"><div><h2>Manage books</h2><p className="sub">Add new titles and maintain inventory</p></div></div>
      <form className="card" onSubmit={add} noValidate style={{ marginBottom: 24 }}>
        <div className="form">
          <label>Title<input className={cls("title")} value={form.title} onChange={set("title")} /></label>
          <label>Author<input className={cls("author")} value={form.author} onChange={set("author")} /></label>
          <label>Category<select className={cls("category")} value={form.category} onChange={set("category")}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Year<input className={cls("year")} type="number" value={form.year} onChange={set("year")} /></label>
          <label>Price (Rs.)<input className={cls("price")} type="number" value={form.price} onChange={set("price")} /></label>
          <label>Stock<input className={cls("stock")} type="number" value={form.stock} onChange={set("stock")} /></label>
          <button className="btn">+ Add book</button>
        </div>
        {err && <p className="err">{err}</p>}
      </form>
      <div className="row" style={{ marginBottom: 12 }}>
        <h3>Inventory ({r.total.toLocaleString()})</h3>
        <select style={{ width: 180 }} value={cat} onChange={(e) => { setPage(1); setCat(e.target.value); }}><option value="">All categories</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="card scroll" style={{ padding: 8 }}>
        <table>
          <thead><tr><th>Title</th><th>Author</th><th>Category</th><th>Price</th><th>Stock</th><th /></tr></thead>
          <tbody>
            {r.data.map((b) => (
              <tr key={b._id}>
                <td>{b.title}</td><td>{b.author}</td><td>{b.category}</td><td>{rs(b.price)}</td>
                <td><Stock n={b.stock} /> {b.stock}</td>
                <td style={{ whiteSpace: "nowrap" }}><button className="btn ghost sm" onClick={() => restock(b)}>Restock</button> <button className="btn bad sm" onClick={() => del(b)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={r.totalPages} set={setPage} />
    </>
  );
}
/* ---------- Admin: dashboard ---------- */
const Bars = ({ rows, label, val, fmt }) => {
  const max = Math.max(1, ...rows.map(val));
  return rows.length === 0 ? <p className="sub">No sales data yet.</p> : rows.map((r, i) => (
    <div className="bar" key={i}><span title={label(r)}>{label(r)}</span><div><i style={{ width: (val(r) / max) * 100 + "%" }} /></div><b>{fmt(r)}</b></div>
  ));
};

function Dashboard({ auth }) {
  const [cat, setCat] = useState([]);
  const [top, setTop] = useState([]);
  const [daily, setDaily] = useState([]);
  const [days, setDays] = useState(30);
  const t = auth.token;
  useEffect(() => {
    api("/reports/sales-by-category", { token: t }).then(setCat).catch(() => {});
    api("/reports/top-books", { token: t }).then(setTop).catch(() => {});
  }, []);
  useEffect(() => { api("/reports/revenue-by-day?days=" + days, { token: t }).then(setDaily).catch(() => {}); }, [days]);
  const revenue = daily.reduce((s, d) => s + d.revenue, 0);
  const orders = daily.reduce((s, d) => s + d.orders, 0);
  return (
    <>
      <div className="head">
        <div><h2>Sales dashboard</h2><p className="sub">Live reports from MongoDB aggregations</p></div>
        <select style={{ width: 170 }} value={days} onChange={(e) => setDays(+e.target.value)}>
          {[7, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </div>
      <div className="kpis">
        <div className="card kpi"><small>Revenue ({days}d)</small><div>{rs(revenue)}</div></div>
        <div className="card kpi"><small>Orders ({days}d)</small><div>{orders}</div></div>
        <div className="card kpi"><small>Units sold (all time)</small><div>{cat.reduce((s, c) => s + c.unitsSold, 0)}</div></div>
        <div className="card kpi"><small>Best category</small><div>{cat[0]?._id || "—"}</div></div>
      </div>
      <div className="two">
        <div className="card"><h3>Revenue per day</h3><br /><Bars rows={daily} label={(r) => r._id} val={(r) => r.revenue} fmt={(r) => rs(r.revenue)} /></div>
        <div className="card"><h3>Sales by category</h3><br /><Bars rows={cat} label={(r) => r._id} val={(r) => r.revenue} fmt={(r) => rs(r.revenue)} /></div>
      </div>
      <div className="card">
        <h3>Top selling books</h3><br />
        <Bars rows={top} label={(r) => r.title} val={(r) => r.unitsSold} fmt={(r) => r.unitsSold + " sold"} />
      </div>
    </>
  );
}

/* ---------- App shell ---------- */
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export default function App() {
  const [auth, setAuth] = useState(() => read("auth", null));
  const [cart, setCart] = useState(() => read("cart", []));
  const [open, setOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [route, setRoute] = useState(() => location.hash.slice(2) || "shop");

  useEffect(() => { const h = () => setRoute(location.hash.slice(2) || "shop"); addEventListener("hashchange", h); return () => removeEventListener("hashchange", h); }, []);
  useEffect(() => localStorage.setItem("cart", JSON.stringify(cart)), [cart]);
  const go = (r) => { location.hash = "/" + r; scrollTo(0, 0); };
  const toast = (m, e = false) => { setToastMsg({ m, e }); setTimeout(() => setToastMsg(null), 3000); };

  function login(d) { localStorage.setItem("auth", JSON.stringify(d)); setAuth(d); go("shop"); }
  function logout() { localStorage.removeItem("auth"); setAuth(null); setCart([]); }
  function addToCart(b) {
    const ex = cart.find((i) => i._id === b._id);
    if (ex && ex.qty >= b.stock) return toast("No more copies available", true);
    setCart(ex ? cart.map((i) => (i._id === b._id ? { ...i, qty: i.qty + 1 } : i)) : [...cart, { _id: b._id, title: b.title, author: b.author, category: b.category, price: b.price, stock: b.stock, qty: 1 }]);
    toast("Added “" + b.title + "” to cart");
  }

  if (!auth) return <Auth onLogin={login} />;
  const admin = auth.user.role === "admin";
  const tabs = [["shop", "Shop"], ["orders", "Orders"], ...(admin ? [["manage", "Manage"], ["dashboard", "Dashboard"]] : [])];
  const count = cart.reduce((s, i) => s + i.qty, 0);

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="logo">Parchment<span> House</span></div>
          <nav className="nav">{tabs.map(([k, l]) => <button key={k} className={route === k ? "on" : ""} onClick={() => go(k)}>{l}</button>)}</nav>
          <div className="who">
            <span>{auth.user.name} · {auth.user.role}</span>
            <button className="btn gold sm cartbtn" onClick={() => setOpen(true)}>🛒 Cart{count > 0 && <b>{count}</b>}</button>
            <button className="btn ghost sm" onClick={logout}>Log out</button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {route === "orders" && <Orders auth={auth} go={go} />}
        {route === "manage" && (admin ? <Manage auth={auth} toast={toast} /> : <div className="empty">Admins only.</div>)}
        {route === "dashboard" && (admin ? <Dashboard auth={auth} /> : <div className="empty">Admins only.</div>)}
        {!["orders", "manage", "dashboard"].includes(route) && <Shop addToCart={addToCart} />}
      </main>
      {open && <Cart cart={cart} setCart={setCart} auth={auth} close={() => setOpen(false)} go={go} />}
      {toastMsg && <div className={"toast" + (toastMsg.e ? " e" : "")}>{toastMsg.m}</div>}
    </>
  );
}