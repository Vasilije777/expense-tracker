export interface Category { id: number; name: string; color: string }
export interface Transaction {
  id: number;
  amount: string; // Prisma Decimal stiže kao string
  description: string;
  date: string;
  category: Category | null;
}
export interface Summary {
  total: number;
  byCategory: { categoryId: number | null; name: string; color: string; total: number }[];
}

const getToken = () => localStorage.getItem("token");
export const setToken = (t: string | null) =>
  t ? localStorage.setItem("token", t) : localStorage.removeItem("token");
export const isLoggedIn = () => !!getToken();

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(getToken() && { Authorization: `Bearer ${getToken()}` }),
    },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Greška");
  return data;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (email: string, password: string) =>
    request<{ token: string }>("/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  categories: () => request<Category[]>("/categories"),
  transactions: (month?: string) => request<Transaction[]>(`/transactions${month ? `?month=${month}` : ""}`),
  summary: (month: string) => request<Summary>(`/transactions/summary?month=${month}`),
  addTransaction: (body: { amount: number; description: string; date: string; categoryId?: number | null }) =>
    request<Transaction>("/transactions", { method: "POST", body: JSON.stringify(body) }),
  updateTransaction: (id: number, body: { categoryId: number | null }) =>
    request<Transaction>(`/transactions/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteTransaction: (id: number) => request<void>(`/transactions/${id}`, { method: "DELETE" }),
  addRule: (keyword: string, categoryId: number) =>
    request<unknown>("/rules", { method: "POST", body: JSON.stringify({ keyword, categoryId }) }),
};
