import { FormEvent, Fragment, useEffect, useState } from "react";
import { api, Category, Insights, Summary, Transaction, TxType } from "../api";
import Dashboard from "../Dashboard";
import { fmt } from "../ui";

export default function Overview({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [insights, setInsights] = useState<Insights | null>(null);

  // filteri
  const [q, setQ] = useState("");
  const [fCat, setFCat] = useState("");
  const [fType, setFType] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const filters = { month, q, categoryId: fCat, type: fType, min, max };

  // forma za unos
  const [type, setType] = useState<TxType>("EXPENSE");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  // "Napravi pravilo"
  const [ruleFor, setRuleFor] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");
  const [ruleCategory, setRuleCategory] = useState("");

  const loadTx = () => api.transactions(filters).then(setItems);
  const loadStats = async () => {
    const [cats, sum, ins] = await Promise.all([api.categories(), api.summary(month), api.insights(month)]);
    setCategories(cats);
    setSummary(sum);
    setInsights(ins);
  };
  const reload = () => Promise.all([loadTx(), loadStats()]);

  useEffect(() => { loadStats(); }, [month]);
  useEffect(() => {
    let alive = true;
    api.transactions(filters).then((r) => alive && setItems(r));
    return () => { alive = false; };
  }, [month, q, fCat, fType, min, max]);

  async function add(e: FormEvent) {
    e.preventDefault();
    await api.addTransaction({ description, amount: Number(amount), date, type });
    setDescription("");
    setAmount("");
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
    else reload();
  }

  async function changeCategory(id: number, value: string) {
    await api.updateTransaction(id, { categoryId: value ? Number(value) : null });
    reload();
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
    await Promise.all(
      items
        .filter((t) => t.type === "EXPENSE" && !t.category && t.description.toLowerCase().includes(kw))
        .map((t) => api.updateTransaction(t.id, { categoryId })),
    );
    setRuleFor(null);
    reload();
  }

  const diff = insights?.expenseDiffPct;

  return (
    <>
      <Dashboard summary={summary} />

      {insights && (insights.forecast !== null || insights.changes.length > 0) && (
        <div className="card">
          <h2>Poređenje i prognoza</h2>
          <div className="stats">
            {insights.forecast !== null && (
              <div className="stat">
                <div className="muted">Prognoza potrošnje do kraja meseca</div>
                <div className="stat-value">{fmt(insights.forecast)}</div>
              </div>
            )}
            {diff !== null && diff !== undefined && (
              <div className="stat">
                <div className="muted">U odnosu na prošli mesec</div>
                <div className={`stat-value ${diff > 0 ? "bad" : "good"}`}>
                  {diff > 0 ? "+" : ""}{diff.toFixed(0)}%
                </div>
              </div>
            )}
          </div>
          <ul className="changes">
            {insights.changes.map((c) => (
              <li key={c.name}>
                <span className="name">{c.name}</span>
                <span className="muted">{fmt(c.previous)} → {fmt(c.current)}</span>
                <span className={`pill ${c.diffPct === null ? "" : c.diffPct > 0 ? "bad" : "good"}`}>
                  {c.diffPct === null ? "novo" : `${c.diffPct > 0 ? "+" : ""}${c.diffPct.toFixed(0)}%`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form className="card row" onSubmit={add}>
        <select value={type} onChange={(e) => setType(e.target.value as TxType)}>
          <option value="EXPENSE">Trošak</option>
          <option value="INCOME">Prihod</option>
        </select>
        <input placeholder={type === "EXPENSE" ? "Opis (npr. Maxi)" : "Opis (npr. Plata)"} value={description} onChange={(e) => setDescription(e.target.value)} required />
        <input type="number" step="0.01" min="0.01" placeholder="Iznos" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <button type="submit">Dodaj</button>
      </form>

      <div className="card">
        <div className="row filters">
          <input placeholder="Pretraga po opisu" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={fCat} onChange={(e) => setFCat(e.target.value)}>
            <option value="">Sve kategorije</option>
            <option value="none">Bez kategorije</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={fType} onChange={(e) => setFType(e.target.value)}>
            <option value="">Troškovi i prihodi</option>
            <option value="EXPENSE">Samo troškovi</option>
            <option value="INCOME">Samo prihodi</option>
          </select>
          <input type="number" placeholder="Min iznos" value={min} onChange={(e) => setMin(e.target.value)} />
          <input type="number" placeholder="Max iznos" value={max} onChange={(e) => setMax(e.target.value)} />
          <button type="button" className="secondary" onClick={() => api.exportCsv(filters)}>Izvezi CSV</button>
        </div>

        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Datum</th><th>Opis</th><th>Kategorija</th><th className="num">Iznos</th><th></th></tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr><td colSpan={5} className="muted">Nema transakcija za ove filtere.</td></tr>
              )}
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
                      {t.type === "EXPENSE" && !t.category && (
                        <button className="link small" onClick={() => openRule(t)}>Napravi pravilo</button>
                      )}
                    </td>
                    <td className={`num ${t.type === "INCOME" ? "good" : ""}`}>
                      {t.type === "INCOME" ? "+" : ""}{fmt(Number(t.amount))}
                    </td>
                    <td><button className="link" onClick={() => api.deleteTransaction(t.id).then(reload)}>✕</button></td>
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
      </div>
    </>
  );
}
