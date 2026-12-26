import { describe, expect, it } from "vitest";
import {
  calculateBalances, calculateSettlements, computeGroupState, ExpenseInput, fromCents, hasMaxTwoDecimals,
  SettlementInput, splitEqual, toCents, Transfer,
} from "./evenup.js";
import { buildIpsQr, normalizeAccount } from "./ips.js";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const expense = (currency: string, amount: number, paidById: number, ids: number[]): ExpenseInput => ({
  currency, amountCents: toCents(amount), paidById, shares: splitEqual(toCents(amount), ids),
});

describe("novac u centima", () => {
  it("toCents / fromCents bez grešaka zaokruživanja", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents("19.99")).toBe(1999);
    expect(fromCents(1999)).toBe(19.99);
  });
  it("hasMaxTwoDecimals", () => {
    expect(hasMaxTwoDecimals(10.25)).toBe(true);
    expect(hasMaxTwoDecimals(10.255)).toBe(false);
  });
});

describe("splitEqual", () => {
  it("jednaka podela bez ostatka", () => {
    expect(splitEqual(30000, [1, 2, 3]).map((s) => s.cents)).toEqual([10000, 10000, 10000]);
  });
  it("100.00 na troje = 33.34 + 33.33 + 33.33 (zbir je uvek tačan)", () => {
    const s = splitEqual(10000, [3, 1, 2]);
    expect(s.map((x) => [x.memberId, x.cents])).toEqual([[1, 3334], [2, 3333], [3, 3333]]);
    expect(sum(s.map((x) => x.cents))).toBe(10000);
  });
  it("jedan cent na dvoje", () => {
    expect(splitEqual(1, [1, 2]).map((s) => s.cents)).toEqual([1, 0]);
  });
  it("ignoriše duplikate i baca grešku bez učesnika", () => {
    expect(splitEqual(900, [1, 1, 2]).length).toBe(2);
    expect(() => splitEqual(100, [])).toThrow();
  });
});

describe("calculateBalances", () => {
  it("platio sam za sve: ostali duguju meni", () => {
    const b = calculateBalances([expense("RSD", 3000, 1, [1, 2, 3])], []);
    expect(b.RSD).toEqual({ 1: 200000, 2: -100000, 3: -100000 }); // 3000 RSD = 300000 para
  });
  it("zbir salda je uvek nula", () => {
    const b = calculateBalances([expense("RSD", 100, 1, [1, 2, 3]), expense("RSD", 55.55, 2, [1, 2, 3, 4])], []);
    expect(sum(Object.values(b.RSD))).toBe(0);
  });
  it("platilac koji nije učesnik: samo potražuje", () => {
    const b = calculateBalances([expense("RSD", 1000, 9, [1, 2])], []);
    expect(b.RSD).toEqual({ 9: 100000, 1: -50000, 2: -50000 });
  });
  it("RSD i EUR se računaju odvojeno", () => {
    const b = calculateBalances([expense("RSD", 1000, 1, [1, 2]), expense("EUR", 20, 2, [1, 2])], []);
    expect(b.RSD).toEqual({ 1: 50000, 2: -50000 });
    expect(b.EUR).toEqual({ 2: 1000, 1: -1000 });
  });
  it("delimično poravnanje smanjuje dug, a ne menja drugu valutu", () => {
    const settlements: SettlementInput[] = [{ currency: "RSD", fromId: 2, toId: 1, cents: toCents(300) }];
    const b = calculateBalances([expense("RSD", 1000, 1, [1, 2]), expense("EUR", 20, 1, [1, 2])], settlements);
    expect(b.RSD).toEqual({ 1: 20000, 2: -20000 }); // 500 − 300 = 200 duga
    expect(b.EUR).toEqual({ 1: 1000, 2: -1000 });
  });
  it("potpuno poravnanje spušta dug na 0", () => {
    const b = calculateBalances([expense("RSD", 1000, 1, [1, 2])], [{ currency: "RSD", fromId: 2, toId: 1, cents: 50000 }]);
    expect(b.RSD).toEqual({ 1: 0, 2: 0 });
  });
  it("preplata okreće smer duga", () => {
    const b = calculateBalances([expense("RSD", 1000, 1, [1, 2])], [{ currency: "RSD", fromId: 2, toId: 1, cents: 60000 }]);
    expect(b.RSD).toEqual({ 1: -10000, 2: 10000 });
  });
});

describe("calculateSettlements", () => {
  const apply = (balances: Record<number, number>, transfers: Transfer[]) => {
    const b = { ...balances };
    transfers.forEach((t) => { b[t.fromId] += t.cents; b[t.toId] -= t.cents; });
    return b;
  };

  it("nema dugova -> nema transfera", () => expect(calculateSettlements({ 1: 0, 2: 0 })).toEqual([]));

  it("dvoje: jedan transfer", () => {
    expect(calculateSettlements({ 1: 5000, 2: -5000 })).toEqual([{ fromId: 2, toId: 1, cents: 5000 }]);
  });

  it("najveći dužnik plaća najvećem poveriocu", () => {
    const t = calculateSettlements({ 1: 7000, 2: 3000, 3: -8000, 4: -2000 });
    expect(t[0]).toEqual({ fromId: 3, toId: 1, cents: 7000 });
    expect(t.length).toBeLessThanOrEqual(3);
  });

  it("posle svih transfera svi saldi su 0", () => {
    const bal = { 1: 12345, 2: -2345, 3: -5000, 4: 700, 5: -5700 };
    expect(Object.values(apply(bal, calculateSettlements(bal))).every((v) => v === 0)).toBe(true);
  });

  it("nasumični slučajevi: saldi se poravnaju sa najviše n−1 transfera", () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let run = 0; run < 200; run++) {
      const n = 2 + Math.floor(rnd() * 7);
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      const expenses: ExpenseInput[] = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => {
        const amount = Math.round((1 + rnd() * 500) * 100) / 100;
        const participants = ids.filter(() => rnd() > 0.3);
        return expense("RSD", amount, ids[Math.floor(rnd() * n)], participants.length ? participants : [ids[0]]);
      });
      const state = computeGroupState(ids, expenses, [])[0];
      const bal = Object.fromEntries(state.balances.map((b) => [b.memberId, b.cents]));
      expect(sum(Object.values(bal))).toBe(0);
      expect(state.transfers.length).toBeLessThanOrEqual(n - 1);
      expect(Object.values(apply(bal, state.transfers)).every((v) => v === 0)).toBe(true);
    }
  });
});

describe("computeGroupState", () => {
  it("vraća sve članove (i sa saldom 0) za svaku valutu", () => {
    const state = computeGroupState([1, 2, 3], [expense("RSD", 1000, 1, [1, 2])], []);
    expect(state).toHaveLength(1);
    expect(state[0].balances.find((b) => b.memberId === 3)?.cents).toBe(0);
    expect(state[0].transfers).toEqual([{ fromId: 2, toId: 1, cents: 50000 }]);
  });
  it("odvojeni transferi po valuti", () => {
    const state = computeGroupState([1, 2], [expense("RSD", 1000, 1, [1, 2]), expense("EUR", 20, 2, [1, 2])], []);
    expect(state.map((s) => s.currency)).toEqual(["EUR", "RSD"]);
    expect(state.find((s) => s.currency === "EUR")!.transfers).toEqual([{ fromId: 1, toId: 2, cents: 1000 }]);
  });
});

describe("IPS QR", () => {
  it("normalizuje račun", () => {
    expect(normalizeAccount("160-0000000000000-00")).toBe("160000000000000000");
    expect(normalizeAccount("160-123456-78")).toBe("160000000012345678");
    expect(normalizeAccount("160000000000000000")).toBe("160000000000000000");
    expect(normalizeAccount("RS35260005601001611379")).toBeNull();
    expect(normalizeAccount("123")).toBeNull();
  });
  it("pravi tekst za RSD", () => {
    expect(buildIpsQr({ account: "160-0000000000000-00", name: "Ana Anić", cents: 123450, currency: "RSD", purpose: "EvenUp Vikend" })).toBe(
      "K:PR|V:01|C:1|R:160000000000000000|N:Ana Anić|I:RSD1234,50|SF:289|S:EvenUp Vikend",
    );
  });
  it("nema QR za EUR, loš račun ili nulti iznos", () => {
    const base = { account: "160-0000000000000-00", name: "Ana", cents: 100, currency: "RSD", purpose: "x" };
    expect(buildIpsQr({ ...base, currency: "EUR" })).toBeNull();
    expect(buildIpsQr({ ...base, account: "abc" })).toBeNull();
    expect(buildIpsQr({ ...base, cents: 0 })).toBeNull();
  });
  it("uklanja znak | iz imena i svrhe", () => {
    const q = buildIpsQr({ account: "160-0000000000000-00", name: "A|B", cents: 100, currency: "RSD", purpose: "x|y" })!;
    expect(q.split("|")).toHaveLength(8);
  });
});
