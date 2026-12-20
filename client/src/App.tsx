import { FormEvent, useEffect, useState } from "react";
import { api, Category, isLoggedIn, setToken, Transaction } from "./api";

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

function Tracker({ onLogout }: { onLogout: () => void }) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    const [tx, cats] = await Promise.all([api.transactions(), api.categories()]);
    setItems(tx);
    setCategories(cats);
  };
  useEffect(() => { load(); }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    await api.addTransaction({ description, amount: Number(amount), date });
    setDescription("");
    setAmount("");
    load();
  }

  async function changeCategory(id: number, value: string) {
    await api.updateTransaction(id, { categoryId: value ? Number(value) : null });
    load();
  }

  return (
    <div className="container">
      <header>
        <h1>Troškovi</h1>
        <button className="link" onClick={onLogout}>Odjavi se</button>
      </header>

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
            <tr key={t.id}>
              <td>{t.date.slice(0, 10)}</td>
              <td>{t.description}</td>
              <td>
                <select value={t.category?.id ?? ""} onChange={(e) => changeCategory(t.id, e.target.value)}>
                  <option value="">Bez kategorije</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </td>
              <td className="num">{Number(t.amount).toFixed(2)}</td>
              <td><button className="link" onClick={() => api.deleteTransaction(t.id).then(load)}>✕</button></td>
            </tr>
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
