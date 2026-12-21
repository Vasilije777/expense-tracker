import { FormEvent, useState } from "react";
import { api } from "../api";
import { errorMessage } from "../ui";

type Suggestion = { id: number; description: string; categoryId: number; categoryName: string };

export default function Assistant({ month }: { month: string }) {
  const [advice, setAdvice] = useState("");
  const [answer, setAnswer] = useState("");
  const [question, setQuestion] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function run<T>(label: string, fn: () => Promise<T>, done: (r: T) => void) {
    setBusy(label); setError("");
    try { done(await fn()); } catch (e) { setError(errorMessage(e)); } finally { setBusy(""); }
  }

  const getAdvice = () => run("advice", () => api.aiAdvice(month), (r) => setAdvice(r.text));
  const categorize = () => run("cat", () => api.aiCategorize(month), (r) => setSuggestions(r.suggestions));
  const ask = (e: FormEvent) => {
    e.preventDefault();
    return run("ask", () => api.aiAsk(month, question), (r) => setAnswer(r.text));
  };

  async function apply(s: Suggestion) {
    await api.updateTransaction(s.id, { categoryId: s.categoryId });
    setSuggestions((cur) => cur?.filter((x) => x.id !== s.id) ?? null);
  }
  async function applyAll() {
    if (!suggestions) return;
    await Promise.all(suggestions.map((s) => api.updateTransaction(s.id, { categoryId: s.categoryId })));
    setSuggestions([]);
  }

  return (
    <>
      <p className="muted small-text">
        AI funkcije šalju sažetak potrošnje (kategorije, iznose i opise transakcija za izabrani mesec) Anthropic API-ju.
      </p>
      {error && <div className="card alert">{error}</div>}

      <div className="card">
        <h2>Saveti za uštedu</h2>
        <button onClick={getAdvice} disabled={!!busy}>{busy === "advice" ? "Analiziram…" : `Daj savete za ${month}`}</button>
        {advice && <div className="ai-text">{advice}</div>}
      </div>

      <div className="card">
        <h2>Pitaj o svojim troškovima</h2>
        <form className="row" onSubmit={ask}>
          <input placeholder="npr. Koliko sam potrošio na kafu ovog meseca?" value={question} onChange={(e) => setQuestion(e.target.value)} required />
          <button type="submit" disabled={!!busy}>{busy === "ask" ? "…" : "Pitaj"}</button>
        </form>
        {answer && <div className="ai-text">{answer}</div>}
      </div>

      <div className="card">
        <h2>AI kategorizacija</h2>
        <p className="muted small-text">Predlaže kategorije za troškove bez kategorije (najviše 50 odjednom). Ništa se ne menja dok ne potvrdiš.</p>
        <button onClick={categorize} disabled={!!busy}>{busy === "cat" ? "Razmišljam…" : "Predloži kategorije"}</button>
        {suggestions && suggestions.length === 0 && <p className="muted">Nema predloga.</p>}
        {suggestions && suggestions.length > 0 && (
          <>
            {suggestions.map((s) => (
              <div key={s.id} className="budget-head">
                <span className="name">{s.description}</span>
                <span className="pill">{s.categoryName}</span>
                <button className="link" onClick={() => apply(s)}>Primeni</button>
              </div>
            ))}
            <button className="secondary" onClick={applyAll}>Primeni sve</button>
          </>
        )}
      </div>
    </>
  );
}
