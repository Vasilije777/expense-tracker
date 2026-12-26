// API za EvenUp (zaseban fajl: ne dira postojeći api.ts)
export type Currency = "RSD" | "EUR";

export interface GroupSummary { id: number; name: string; currency: Currency; shareToken: string; memberCount: number; expenseCount: number; createdAt: string }
export interface Member { id: number; name: string; bankAccount: string | null; claimed: boolean }
export interface GroupExpense {
  id: number; title: string; amount: number; currency: Currency; paidById: number; date: string;
  splits: { memberId: number; share: number; imported: boolean }[];
}
export interface SettlementItem { id: number; fromId: number; toId: number; amount: number; currency: Currency; createdAt: string }
export interface Transfer { fromId: number; toId: number; amount: number; ipsQr: string | null }
export interface CurrencyBalance { currency: Currency; balances: { memberId: number; amount: number }[]; transfers: Transfer[] }
export interface GroupState {
  group: { id: number; name: string; currency: Currency; shareToken: string; isOwner: boolean };
  members: Member[];
  myMemberId: number | null;
  expenses: GroupExpense[];
  settlements: SettlementItem[];
  balances: CurrencyBalance[];
}

const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/evenup`;

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("token");
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Greška");
  return data as T;
}
const send = (method: string, body?: unknown): RequestInit => ({ method, body: JSON.stringify(body ?? {}) });

export const evenup = {
  groups: () => req<GroupSummary[]>("/groups"),
  createGroup: (body: { name: string; currency: Currency; members: { name: string; bankAccount?: string }[]; myMemberIndex?: number }) =>
    req<{ id: number; name: string; shareToken: string }>("/groups", send("POST", body)),
  deleteGroup: (token: string) => req<void>(`/groups/${token}`, { method: "DELETE" }),
  state: (token: string) => req<GroupState>(`/groups/${token}`),
  addExpense: (
    token: string,
    body: { title: string; amount: number; currency: Currency; paidById: number; date: string; participantIds?: number[]; shares?: { memberId: number; amount: number }[] },
  ) => req<{ id: number }>(`/groups/${token}/expenses`, send("POST", body)),
  deleteExpense: (token: string, id: number) => req<void>(`/groups/${token}/expenses/${id}`, { method: "DELETE" }),
  settle: (token: string, body: { fromId: number; toId: number; amount: number; currency: Currency }) =>
    req<{ id: number }>(`/groups/${token}/settle`, send("POST", body)),
  deleteSettlement: (token: string, id: number) => req<void>(`/groups/${token}/settlements/${id}`, { method: "DELETE" }),
  addMember: (token: string, body: { name: string; bankAccount?: string }) => req<{ id: number }>(`/groups/${token}/members`, send("POST", body)),
  updateMember: (token: string, id: number, body: { name?: string; bankAccount?: string | null }) =>
    req<{ ok: boolean }>(`/groups/${token}/members/${id}`, send("PATCH", body)),
  claim: (token: string, memberId: number) => req<{ ok: boolean }>(`/groups/${token}/claim`, send("POST", { memberId })),
  importShare: (token: string) => req<{ imported: number; skippedOtherCurrency: number }>(`/groups/${token}/import-share`, send("POST")),
};

export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("sr-RS", { style: "currency", currency, minimumFractionDigits: 2 }).format(amount);

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}

export const groupUrl = (token: string) => `${location.origin}/evenup/${token}`;
