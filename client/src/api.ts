export type TxType = "EXPENSE" | "INCOME";

export interface Category { id: number; name: string; color: string }
export interface Transaction {
  id: number;
  amount: string; // Prisma Decimal stiže kao string
  description: string;
  date: string;
  type: TxType;
  category: Category | null;
}
export interface Summary {
  total: number;
  expense: number;
  income: number;
  balance: number;
  savingsRate: number | null;
  byCategory: { categoryId: number | null; name: string; color: string; total: number }[];
}
export interface Insights {
  month: string;
  expense: number;
  income: number;
  prevExpense: number;
  expenseDiffPct: number | null;
  forecast: number | null;
  changes: { name: string; current: number; previous: number; diffPct: number | null }[];
}
export interface Budget { id: number; categoryId: number; categoryName: string; limit: number; spent: number }
export interface Goal { id: number; name: string; target: number; saved: number; deadline: string | null }
export interface RecurringItem {
  id: number;
  description: string;
  amount: string;
  type: TxType;
  dayOfMonth: number;
  category: Category | null;
}
export interface ImportRow {
  date: string;
  description: string;
  amount: number;
  type: TxType;
  categoryId: number | null;
  duplicate: boolean;
}
export interface Filters { month?: string; q?: string; categoryId?: string; type?: string; min?: string; max?: string }

const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api`;

const getToken = () => localStorage.getItem("token");
export const setToken = (t: string | null) =>
  t ? localStorage.setItem("token", t) : localStorage.removeItem("token");
export const isLoggedIn = () => !!getToken();

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => v && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

const authHeaders = (): Record<string, string> => {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...authHeaders() },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Greška");
  return data;
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  login: (email: string, password: string) => request<{ token: string }>("/auth/login", json("POST", { email, password })),
  register: (email: string, password: string) => request<{ token: string }>("/auth/register", json("POST", { email, password })),

  categories: () => request<Category[]>("/categories"),
  addRule: (keyword: string, categoryId: number) => request<unknown>("/rules", json("POST", { keyword, categoryId })),

  transactions: (f: Filters) => request<Transaction[]>(`/transactions${qs({ ...f })}`),
  summary: (month: string) => request<Summary>(`/transactions/summary${qs({ month })}`),
  insights: (month: string) => request<Insights>(`/insights${qs({ month })}`),
  addTransaction: (body: { amount: number; description: string; date: string; type?: TxType; categoryId?: number | null }) =>
    request<Transaction>("/transactions", json("POST", body)),
  updateTransaction: (id: number, body: { categoryId?: number | null }) =>
    request<Transaction>(`/transactions/${id}`, json("PATCH", body)),
  deleteTransaction: (id: number) => request<void>(`/transactions/${id}`, { method: "DELETE" }),
  async exportCsv(f: Filters) {
    const res = await fetch(`${BASE}/transactions/export.csv${qs({ ...f })}`, { headers: authHeaders() });
    if (!res.ok) throw new Error("Izvoz nije uspeo");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "troskovi.csv";
    a.click();
    URL.revokeObjectURL(url);
  },

  budgets: (month: string) => request<Budget[]>(`/budgets${qs({ month })}`),
  setBudget: (categoryId: number, monthlyLimit: number) => request<unknown>("/budgets", json("PUT", { categoryId, monthlyLimit })),
  deleteBudget: (id: number) => request<void>(`/budgets/${id}`, { method: "DELETE" }),

  goals: () => request<Goal[]>("/goals"),
  addGoal: (body: { name: string; target: number; deadline: string | null }) => request<Goal>("/goals", json("POST", body)),
  updateGoal: (id: number, body: { addAmount?: number }) => request<Goal>(`/goals/${id}`, json("PATCH", body)),
  deleteGoal: (id: number) => request<void>(`/goals/${id}`, { method: "DELETE" }),

  recurring: () => request<RecurringItem[]>("/recurring"),
  addRecurring: (body: { description: string; amount: number; type: TxType; categoryId: number | null; dayOfMonth: number }) =>
    request<RecurringItem>("/recurring", json("POST", body)),
  deleteRecurring: (id: number) => request<void>(`/recurring/${id}`, { method: "DELETE" }),
  runRecurring: () => request<{ created: number }>("/recurring/run", json("POST", {})),

  importPreview: (csv: string, invert: boolean) => request<ImportRow[]>("/import/preview", json("POST", { csv, invert })),
  importCommit: (rows: Omit<ImportRow, "duplicate">[]) =>
    request<{ imported: number; skipped: number }>("/import/commit", json("POST", { rows })),

  aiAdvice: (month: string) => request<{ text: string }>("/ai/advice", json("POST", { month })),
  aiAsk: (month: string, question: string) => request<{ text: string }>("/ai/ask", json("POST", { month, question })),
  aiCategorize: (month: string) =>
    request<{ suggestions: { id: number; description: string; categoryId: number; categoryName: string }[] }>(
      "/ai/categorize",
      json("POST", { month }),
    ),
};
