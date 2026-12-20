import { FormEvent, Fragment, useEffect, useState } from "react";
import { api, Category, isLoggedIn, setToken, Summary, Transaction } from "./api";
import Dashboard, { fmt } from "./Dashboard";

function Auth({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const { token } = await (mode === "login" ? api.login : api.register)(email, password);
      setToken(token);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h1>{mode === "login" ? "Prijava" : "Registracija"}</h1>
      <input type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Lozinka (min. 8 karaktera)" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="error">{error}</p>}
      <button type="submit">{mode === "login" ? "Prijavi se" : "Napravi nalog"}</button>
      <button type="button" className="link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? "Nemaš nalog? Registruj se" : "Već imaš nalog? Prijavi se"}
      </button>
    </form>
  );
}

const currentMonth = () => new Date().toISOString().slice(0, 7);

function Tracker({ onLogout }: { onLogout: () => void }) {
  const [month, setMonth] = useState(currentMonth());
  const [items, setItems] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  // "Napravi pravilo": id troška za koji je forma otvorena
  const [ruleFor, setRuleFor] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");
  const [ruleCategory, setRuleCategory] = useState("");

  const load = async () => {
    const [tx, cats, sum] = await Promise.all([api.transactions(month), api.categories(), api.summary(month)]);
    setItems(tx);
    setCategories(cats);
    setSummary(sum);
  };
  useEffect(() => { load(); }, [month]);

  async function add(e: FormEvent) {
    e.preventDefault();
    await api.addTransaction({ description, amount: Number(amount), date });
    setDescription("");
    setAmount("");
    // ako je dodat trošak iz drugog meseca, prebaci pogled na taj mesec
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
    else load();
  }

  async function changeCategory(id: number, value: string) {
    await api.updateTransaction(id, { categoryId: value ? Number(value) : null });
    load();
  }

  function openRule(t: Transaction) {
    setRuleFor(t.id);
    setKeyword(t.description.toLowerCase());
    setRuleCategory("");
  }

  async function saveRule(e: FormEvent) {
    e.preventDefault();
    const kw = keyword.trim().toLowerCase();
    if (!kw || !ruleCategory) return;
    const categoryId = Number(ruleCategory);
    await api.addRule(kw, categoryId);
    // primeni pravilo i na već unete troškove ovog meseca koji nemaju kategoriju
    await Promise.all(
      items
        .filter((t) => !t.category && t.description.toLowerCase().includes(kw))
        .map((t) => api.updateTransaction(t.id, { categoryId })),
    );
    setRuleFor(null);
    load();
  }

  return (
    <div className="container">
      <header>
        <h1>Troškovi</h1>
        <div className="header-actions">
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <button className="link" onClick={onLogout}>Odjavi se</button>
        </div>
      </header>

      <Dashboard summary={summary} />

      <form className="card row" onSubmit={add}>
        <input placeholder="Opis (npr. Maxi)" value={description} onChange={(e) => setDescription(e.target.value)} required />
        <input type="number" step="0.01" min="0" placeholder="Iznos" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <button type="submit">Dodaj</button>
      </form>

      <table className="card">
        <thead>
          <tr><th>Datum</th><th>Opis</th><th>Kategorija</th><th className="num">Iznos</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((t) => (
            <Fragment key={t.id}>
              <tr>
                <td>{t.date.slice(0, 10)}</td>
                <td>{t.description}</td>
                <td>
                  <select value={t.category?.id ?? ""} onChange={(e) => changeCategory(t.id, e.target.value)}>
                    <option value="">Bez kategorije</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {!t.category && (
                    <button className="link small" onClick={() => openRule(t)}>Napravi pravilo</button>
                  )}
                </td>
                <td className="num">{fmt(Number(t.amount))}</td>
                <td><button className="link" onClick={() => api.deleteTransaction(t.id).then(load)}>✕</button></td>
              </tr>
              {ruleFor === t.id && (
                <tr>
                  <td colSpan={5}>
                    <form className="rule-form" onSubmit={saveRule}>
                      <span>Ako opis sadrži</span>
                      <input value={keyword} onChange={(e) => setKeyword(e.target.value)} required />
                      <span>→</span>
                      <select value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value)} required>
                        <option value="">Izaberi kategoriju</option>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <button type="submit">Sačuvaj</button>
                      <button type="button" className="link" onClick={() => setRuleFor(null)}>Otkaži</button>
                    </form>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(isLoggedIn());
  return loggedIn ? (
    <Tracker onLogout={() => { setToken(null); setLoggedIn(false); }} />
  ) : (
    <Auth onDone={() => setLoggedIn(true)} />
  );
}
