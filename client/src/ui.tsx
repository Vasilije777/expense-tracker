import { ReactNode } from "react";

export const fmt = (n: number) =>
  n.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Progress({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? value / max : 0;
  const cls = ratio >= 1 ? "over" : ratio >= 0.8 ? "warn" : "ok";
  return (
    <div className="progress">
      <div className={cls} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="stat">
      <div className="muted">{label}</div>
      <div className={`stat-value ${tone ?? ""}`}>{value}</div>
      {sub && <div className="muted small-text">{sub}</div>}
    </div>
  );
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Došlo je do greške");
