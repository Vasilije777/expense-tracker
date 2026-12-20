import { FormEvent, useEffect, useState } from "react";
import { api, Category, RecurringItem, TxType } from "../api";
import { fmt } from "../ui";

export default function Recurring() {
  const [items, setItems] = useState<RecurringItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [type, setType] = useState<TxType>("EXPENSE");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("1");
  const [categoryId, setCategoryId] = useState("");

  const load = async () => {
    const [r, c] = await Promise.all([api.recurring(), api.categories()]);
    setItems(r);
    setCategories(c);
  };
  useEffect(() => { load(); }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    await api.addRecurring({
      description, type, amount: Number(amount), dayOfMonth: Number(day),
      categoryId: categoryId ? Number(categoryId) : null,
    });
    setDescription(""); setAmount("");
    await api.runRecurring(); // ako je dan već prošao, odmah dodaj za ovaj mesec
    load();
  }

  return (
    <>
      <form className="card row" onSubmit={create}>
        <select value={type} onChange={(e) => setType(e.target.value as TxType)}>
          <option value="EXPENSE">Trošak</option>
          <option value="INCOME">Prihod</option>
        </select>
        <input placeholder="Opis (npr. Kirija)" value={description} onChange={(e) => setDescription(e.target.value)} required />
        <input type="number" min="0.01" step="0.01" placeholder="Iznos" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <input type="number" min="1" max="31" value={day} onChange={(e) => setDay(e.target.value)} title="Dan u mesecu" required />
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Bez kategorije</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="submit">Dodaj</button>
      </form>

      <div className="card">
        <h2>Ponavljajuće stavke</h2>
        <p className="muted small-text">Dodaju se automatski jednom mesečno, kad otvoriš aplikaciju posle zadatog dana.</p>
        {items.length === 0 && <p className="muted">Još nema stavki.</p>}
        {items.map((r) => (
          <div key={r.id} className="budget-head">
            <span className="name">{r.description}</span>
            <span className="muted">svakog {r.dayOfMonth}. · {r.category?.name ?? "Bez kategorije"}</span>
            <span className={r.type === "INCOME" ? "good" : ""}>{r.type === "INCOME" ? "+" : ""}{fmt(Number(r.amount))}</span>
            <button className="link" onClick={() => api.deleteRecurring(r.id).then(load)}>✕</button>
          </div>
        ))}
      </div>
    </>
  );
}
