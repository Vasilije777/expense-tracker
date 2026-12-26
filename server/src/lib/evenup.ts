/**
 * EvenUp: podela troškova i poravnanje dugova.
 * Svi iznosi se računaju u celim centima/parama (celi brojevi) da ne bi bilo grešaka zaokruživanja.
 */
export type Cents = number;

export const CURRENCIES = ["RSD", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const toCents = (amount: number | string): Cents => Math.round(Number(amount) * 100);
export const fromCents = (c: Cents): number => Math.round(c) / 100;
export const hasMaxTwoDecimals = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

export interface Share { memberId: number; cents: Cents }

/** Jednaka podela. Ostatak (u centima) dobijaju prvi učesnici po redosledu id-a, pa je zbir uvek tačan. */
export function splitEqual(totalCents: Cents, memberIds: number[]): Share[] {
  const ids = [...new Set(memberIds)].sort((a, b) => a - b);
  if (ids.length === 0) throw new Error("Nema učesnika");
  const base = Math.floor(totalCents / ids.length);
  let rest = totalCents - base * ids.length;
  return ids.map((memberId) => ({ memberId, cents: base + (rest-- > 0 ? 1 : 0) }));
}

export interface ExpenseInput { currency: string; amountCents: Cents; paidById: number; shares: Share[] }
export interface SettlementInput { currency: string; fromId: number; toId: number; cents: Cents }
export interface Transfer { fromId: number; toId: number; cents: Cents }

/**
 * Neto saldo po valuti i članu. Pozitivan = drugi duguju njemu, negativan = on duguje.
 * saldo = ukupno platio − ukupno njegov udeo + poravnanja koja je on platio − poravnanja koja je primio
 */
export function calculateBalances(expenses: ExpenseInput[], settlements: SettlementInput[]): Record<string, Record<number, Cents>> {
  const out: Record<string, Record<number, Cents>> = {};
  const add = (currency: string, id: number, c: Cents) => {
    const m = (out[currency] ??= {});
    m[id] = (m[id] ?? 0) + c;
  };
  for (const e of expenses) {
    add(e.currency, e.paidById, e.amountCents);
    for (const s of e.shares) add(e.currency, s.memberId, -s.cents);
  }
  for (const s of settlements) {
    add(s.currency, s.fromId, s.cents); // platio dug -> njegov saldo raste ka nuli
    add(s.currency, s.toId, -s.cents); // primio uplatu -> potraživanje opada
  }
  return out;
}

/**
 * Pohlepno poravnanje: najveći dužnik plaća najvećem poveriocu, pa ponovo.
 * Daje najviše (broj članova − 1) transfera. Garantovano minimalan broj nije u svakom slučaju,
 * ali je u praksi (mala društva) gotovo uvek optimalan.
 */
export function calculateSettlements(balances: Record<number, Cents>): Transfer[] {
  const debtors: { id: number; left: Cents }[] = [];
  const creditors: { id: number; left: Cents }[] = [];
  for (const [k, v] of Object.entries(balances)) {
    if (v < 0) debtors.push({ id: Number(k), left: -v });
    else if (v > 0) creditors.push({ id: Number(k), left: v });
  }
  const byLeftDesc = (a: { id: number; left: number }, b: { id: number; left: number }) => b.left - a.left || a.id - b.id;

  const transfers: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort(byLeftDesc);
    creditors.sort(byLeftDesc);
    const d = debtors[0];
    const c = creditors[0];
    const cents = Math.min(d.left, c.left);
    transfers.push({ fromId: d.id, toId: c.id, cents });
    d.left -= cents;
    c.left -= cents;
    if (d.left === 0) debtors.shift();
    if (c.left === 0) creditors.shift();
  }
  return transfers;
}

/** Stanje cele grupe: za svaku valutu posebno saldo svakog člana i predloženi transferi (valute se ne mešaju). */
export function computeGroupState(memberIds: number[], expenses: ExpenseInput[], settlements: SettlementInput[]) {
  const balances = calculateBalances(expenses, settlements);
  return Object.keys(balances)
    .sort()
    .map((currency) => {
      const full: Record<number, Cents> = {};
      memberIds.forEach((id) => { full[id] = balances[currency][id] ?? 0; });
      return {
        currency,
        balances: memberIds.map((id) => ({ memberId: id, cents: full[id] })),
        transfers: calculateSettlements(full),
      };
    });
}
