import { ChangeEvent, useEffect, useState } from "react";
import { api, Category, ImportRow } from "../api";
import { errorMessage, fmt } from "../ui";

// Banke često izvoze u Windows-1250; pokušaj UTF-8, pa pređi na 1250.
async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1250").decode(buf);
  }
}

export default function Import() {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [invert, setInvert] = useState(false);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => { api.categories().then(setCategories); }, []);

  async function preview(text: string, inv: boolean) {
    setError(""); setResult("");
    try {
      setRows(await api.importPreview(text, inv));
    } catch (e) {
      setRows(null);
      setError(errorMessage(e));
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await readText(f);
    setCsv(text);
    setFileName(f.name);
    preview(text, invert);
  }

  const fresh = rows?.filter((r) => !r.duplicate) ?? [];
  const catName = (id: number | null) => categories.find((c) => c.id === id)?.name ?? "—";

  async function commit() {
    try {
      const { imported, skipped } = await api.importCommit(
        fresh.map(({ date, description, amount, type, categoryId }) => ({ date, description, amount, type, categoryId })),
      );
      setResult(`Uvezeno ${imported} transakcija${skipped ? `, preskočeno ${skipped} duplikata` : ""}.`);
      setRows(null); setCsv(""); setFileName("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="card">
      <h2>Uvoz bankovnog izvoda (CSV)</h2>
      <p className="muted small-text">
        Fajl treba da ima zaglavlje (npr. Datum, Opis, Iznos ili Zaduženje/Odobrenje). Postojeća pravila se
        primenjuju automatski, a duplikati se prepoznaju i preskaču.
      </p>

      <div className="row">
        <input type="file" accept=".csv,.txt" onChange={onFile} />
        <label className="check">
          <input
            type="checkbox"
            checked={invert}
            onChange={(e) => { setInvert(e.target.checked); if (csv) preview(csv, e.target.checked); }}
          />
          Pozitivan iznos je trošak (obrni znak)
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {result && <p className="good">{result}</p>}

      {rows && (
        <>
          <p>
            <strong>{fileName}</strong>: {rows.length} redova · {fresh.length} novih · {rows.length - fresh.length} duplikata ·{" "}
            {fresh.filter((r) => r.type === "EXPENSE" && r.categoryId === null).length} troškova bez kategorije
          </p>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>Datum</th><th>Opis</th><th>Kategorija</th><th className="num">Iznos</th><th></th></tr></thead>
              <tbody>
                {rows.slice(0, 15).map((r, i) => (
                  <tr key={i} className={r.duplicate ? "dim" : ""}>
                    <td>{r.date}</td>
                    <td>{r.description}</td>
                    <td>{r.type === "INCOME" ? "Prihod" : catName(r.categoryId)}</td>
                    <td className={`num ${r.type === "INCOME" ? "good" : ""}`}>{r.type === "INCOME" ? "+" : ""}{fmt(r.amount)}</td>
                    <td>{r.duplicate && <span className="pill">duplikat</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 15 && <p className="muted small-text">Prikazano prvih 15 od {rows.length} redova.</p>}
          <button onClick={commit} disabled={fresh.length === 0}>Uvezi {fresh.length} transakcija</button>
        </>
      )}
    </div>
  );
}
