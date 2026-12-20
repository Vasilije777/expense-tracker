import { FormEvent, useEffect, useState } from "react";
import { api, Goal } from "../api";
import { fmt, Progress } from "../ui";

function monthlyNeeded(g: Goal): string | null {
  if (!g.deadline) return null;
  const left = g.target - g.saved;
  if (left <= 0) return null;
  const ms = new Date(g.deadline).getTime() - Date.now();
  if (ms <= 0) return "Rok je prošao";
  const months = Math.max(1, Math.ceil(ms / (30.44 * 24 * 3600 * 1000)));
  return `Treba da odvajaš ${fmt(left / months)} mesečno (${months} mes.)`;
}

export default function Goals() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [add, setAdd] = useState<Record<number, string>>({});

  const load = () => api.goals().then(setGoals);
  useEffect(() => { load(); }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    await api.addGoal({ name, target: Number(target), deadline: deadline || null });
    setName(""); setTarget(""); setDeadline("");
    load();
  }

  async function deposit(id: number) {
    const v = Number(add[id]);
    if (!v) return;
    await api.updateGoal(id, { addAmount: v });
    setAdd({ ...add, [id]: "" });
    load();
  }

  return (
    <>
      <form className="card row" onSubmit={create}>
        <input placeholder="Cilj (npr. Putovanje)" value={name} onChange={(e) => setName(e.target.value)} required />
        <input type="number" min="1" placeholder="Ciljani iznos" value={target} onChange={(e) => setTarget(e.target.value)} required />
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} title="Rok (opciono)" />
        <button type="submit">Dodaj cilj</button>
      </form>

      <div className="card">
        <h2>Ciljevi štednje</h2>
        {goals.length === 0 && <p className="muted">Još nema ciljeva.</p>}
        {goals.map((g) => (
          <div key={g.id} className="budget">
            <div className="budget-head">
              <span className="name">{g.name}</span>
              <span className="muted">{fmt(g.saved)} / {fmt(g.target)}</span>
              <button className="link" onClick={() => api.deleteGoal(g.id).then(load)}>✕</button>
            </div>
            <Progress value={g.saved} max={g.target} />
            <div className="muted small-text">
              {g.saved >= g.target ? "🎉 Cilj ostvaren!" : monthlyNeeded(g) ?? "Bez roka"}
              {g.deadline && ` · rok ${g.deadline}`}
            </div>
            <div className="row">
              <input type="number" placeholder="Dodaj uštedu" value={add[g.id] ?? ""} onChange={(e) => setAdd({ ...add, [g.id]: e.target.value })} />
              <button type="button" className="secondary" onClick={() => deposit(g.id)}>Uplati</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
