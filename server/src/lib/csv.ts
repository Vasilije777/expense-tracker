export type TxType = "EXPENSE" | "INCOME";
export interface ParsedRow {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // uvek pozitivan
  type: TxType;
}

const strip = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj").toLowerCase().trim();

/** Prepoznaje "1.234,56", "1,234.56", "1500,00", "-1.500", "RSD 1 500,00" ... */
export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[^\d.,\-+]/g, "");
  if (!/\d/.test(s)) return null;
  const neg = s.startsWith("-") || s.endsWith("-");
  s = s.replace(/[+-]/g, "");

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastComma >= 0) {
    s = (s.match(/,/g) as string[]).length > 1 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0) {
    const dots = (s.match(/\./g) as string[]).length;
    if (dots > 1 || /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, ""); // "1.500" = 1500
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/** Podržava YYYY-MM-DD, DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY (sa opcionim vremenom iza). */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let y: string, mo: string, d: string;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    [, y, mo, d] = m;
  } else {
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (!m) return null;
    [, d, mo, y] = m;
  }
  const dt = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (dt.getUTCMonth() !== Number(mo) - 1 || dt.getUTCDate() !== Number(d)) return null;
  return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

function detectDelimiter(line: string): string {
  const counts = [";", ",", "\t"].map((d) => [d, line.split(d).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ";";
}

function splitCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else cell += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

interface Cols { date: number; desc: number; debit: number; credit: number; amount: number }

function mapColumns(h: string[]): Cols {
  const find = (words: string[]) => {
    for (const w of words) {
      const i = h.findIndex((c) => c.includes(w));
      if (i >= 0) return i;
    }
    return -1;
  };
  return {
    date: find(["datum", "date"]),
    desc: find(["opis", "svrha", "description", "details", "primalac", "naziv", "merchant", "poziv"]),
    debit: find(["zaduz", "duguje", "debit", "isplata", "rashod"]),
    credit: find(["odobr", "potraz", "credit", "uplata", "prihod"]),
    amount: find(["iznos", "amount", "vrednost"]),
  };
}

/**
 * Parsira bankovni CSV izvod.
 * - Dve kolone (zaduženje/odobrenje): zaduženje = trošak, odobrenje = prihod.
 * - Jedna kolona iznosa: negativan = trošak, pozitivan = prihod (opts.invert obrće).
 */
export function parseCsv(text: string, opts: { invert?: boolean } = {}): ParsedRow[] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const rows = splitCsv(clean, detectDelimiter(firstLine)).filter((r) => r.some((c) => c.trim()));

  let headerIdx = -1;
  let cols: Cols = { date: -1, desc: -1, debit: -1, credit: -1, amount: -1 };
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const c = mapColumns(rows[i].map(strip));
    if (c.date >= 0 && (c.amount >= 0 || c.debit >= 0 || c.credit >= 0)) {
      headerIdx = i;
      cols = c;
      break;
    }
  }
  if (headerIdx < 0) {
    throw new Error("Nisam prepoznao kolone. Izvod mora imati zaglavlje sa kolonama kao što su Datum, Opis i Iznos.");
  }

  const out: ParsedRow[] = [];
  for (const r of rows.slice(headerIdx + 1)) {
    const date = parseDate(r[cols.date] ?? "");
    if (!date) continue;
    const description = ((cols.desc >= 0 ? r[cols.desc] : "") ?? "").trim().replace(/\s+/g, " ") || "Bez opisa";

    let amount = 0;
    let type: TxType = "EXPENSE";
    if (cols.debit >= 0 || cols.credit >= 0) {
      const d = Math.abs(parseAmount(r[cols.debit] ?? "") ?? 0);
      const c = Math.abs(parseAmount(r[cols.credit] ?? "") ?? 0);
      if (d > 0) { amount = d; type = "EXPENSE"; }
      else if (c > 0) { amount = c; type = "INCOME"; }
      else continue;
    } else {
      const a = parseAmount(r[cols.amount] ?? "");
      if (a === null || a === 0) continue;
      let isExpense = a < 0;
      if (opts.invert) isExpense = !isExpense;
      amount = Math.abs(a);
      type = isExpense ? "EXPENSE" : "INCOME";
    }
    out.push({ date, description, amount, type });
  }
  return out;
}
