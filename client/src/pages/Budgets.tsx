import { FormEvent, useEffect, useState } from "react";
import { api, Budget, Category } from "../api";
import { fmt, Progress } from "../ui";

export default function Budgets({ month }: { month: string }) {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [limit, setLimit] = useState("");

  const load = async () => {
    const [b, c] = await Promise.all([api.budgets(month), api.categories()]);
    setBudgets(b);
    setCategories(c);
  };
  useEffect(() => { load(); }, [month]);

  async function save(e: FormEvent) {
    e.preventDefault();
    await api.setBudget(Number(categoryId), Number(limit));
    setLimit("");
    load();
  }

  const warnings = budgets.filter((b) => b.limit > 0 && b.spent / b.limit >= 0.8);

  return (
    <>
      {warnings.length > 0 && (
        <div className="card alert">
          {warnings.map((b) => (
            <div key={b.id}>
              {b.spent > b.limit
                ? <>⚠️ <strong>{b.categoryName}</strong>: prekoračen budžet za {fmt(b.spent - b.limit)}</>
                : <>⚠️ <strong>{b.categoryName}</strong>: potrošeno {Math.round((b.spent / b.limit) * 100)}% budžeta</>}
            </div>
          ))}
        </div>
      )}

      <form className="card row" onSubmit={save}>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
          <option value="">Kategorija</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="number" min="1" step="1" placeholder="Mesečni limit" value={limit} onChange={(e) => setLimit(e.target.value)} required />
        <button type="submit">Postavi budžet</button>
      </form>

      <div className="card">
        <h2>Budžeti za {month}</h2>
        {budgets.length === 0 && <p className="muted">Još nema budžeta. Postavi limit za kategoriju iznad.</p>}
        {budgets.map((b) => (
          <div key={b.id} className="budget">
            <div className="budget-head">
              <span className="name">{b.categoryName}</span>
              <span className="muted">{fmt(b.spent)} / {fmt(b.limit)}</span>
              <button className="link" onClick={() => api.deleteBudget(b.id).then(load)}>✕</button>
            </div>
            <Progress value={b.spent} max={b.limit} />
          </div>
        ))}
      </div>
    </>
  );
}
