import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { Summary } from "./api";

// Paleta usklađena sa crno-plavom temom. Boja zavisi od id-a kategorije,
// pa ostaje ista iz meseca u mesec (umesto boje iz baze).
const PALETTE = [
  "#3b82f6", "#22d3ee", "#8b5cf6", "#14b8a6", "#f472b6",
  "#f59e0b", "#6366f1", "#34d399", "#fb7185", "#38bdf8",
];
const colorFor = (categoryId: number | null) =>
  categoryId === null ? "#64748b" : PALETTE[categoryId % PALETTE.length];

export const fmt = (n: number) =>
  n.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Dashboard({ summary }: { summary: Summary | null }) {
  if (!summary) return null;

  if (summary.byCategory.length === 0) {
    return (
      <div className="card">
        <p>Nema troškova za izabrani mesec.</p>
      </div>
    );
  }

  const top = summary.byCategory[0]; // server ih već vraća sortirane od najveće
  const pct = (v: number) => (summary.total > 0 ? (v / summary.total) * 100 : 0);

  return (
    <div className="card">
      <div className="dash-head">
        <div>
          <div className="muted">Ukupno potrošeno</div>
          <div className="big">{fmt(summary.total)}</div>
        </div>
        <div className="muted right">
          Najviše trošiš na <strong>{top.name}</strong> ({pct(top.total).toFixed(0)}%)
        </div>
      </div>

      <div className="dash">
        <div className="chart">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={summary.byCategory}
                dataKey="total"
                nameKey="name"
                innerRadius={55}
                outerRadius={90}
                paddingAngle={2}
                stroke="#0f172a"
                strokeWidth={2}
              >
                {summary.byCategory.map((c) => (
                  <Cell key={c.name} fill={colorFor(c.categoryId)} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v) => fmt(Number(v))}
                contentStyle={{ background: "#0b1224", border: "1px solid #1e2a4a", borderRadius: 8 }}
                itemStyle={{ color: "#e6ecff" }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <ul className="legend">
          {summary.byCategory.map((c) => (
            <li key={c.name}>
              <div className="legend-row">
                <span className="dot" style={{ background: colorFor(c.categoryId), color: colorFor(c.categoryId) }} />
                <span className="name">{c.name}</span>
                <span className="muted">{pct(c.total).toFixed(0)}%</span>
                <span className="amount">{fmt(c.total)}</span>
              </div>
              <div className="bar">
                <div
                  style={{
                    width: `${pct(c.total)}%`,
                    background: `linear-gradient(90deg, ${colorFor(c.categoryId)}, ${colorFor(c.categoryId)}99)`,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
