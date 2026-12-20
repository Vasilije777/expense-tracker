import { describe, expect, it } from "vitest";
import { parseAmount, parseCsv, parseDate } from "./csv.js";
import { daysInMonth, forecast, pctChange, prevMonth, monthRange } from "./dates.js";
import { matchRule } from "./rules.js";

describe("parseAmount", () => {
  it.each([
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["1500,00", 1500],
    ["1500", 1500],
    ["-1.500", -1500],
    ["0.50", 0.5],
    ["15,5", 15.5],
    ["RSD 1 500,00", 1500],
    ["1.234.567,89", 1234567.89],
  ])("%s -> %s", (input, expected) => {
    expect(parseAmount(input)).toBeCloseTo(expected as number, 2);
  });
  it("vraća null za tekst bez cifara", () => {
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("")).toBeNull();
  });
});

describe("parseDate", () => {
  it("podržava više formata", () => {
    expect(parseDate("2026-12-05")).toBe("2026-12-05");
    expect(parseDate("05.12.2026.")).toBe("2026-12-05");
    expect(parseDate("5/12/2026")).toBe("2026-12-05");
    expect(parseDate("05-12-2026 14:30")).toBe("2026-12-05");
  });
  it("odbija nepostojeće datume", () => {
    expect(parseDate("31.02.2026")).toBeNull();
    expect(parseDate("nije datum")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("izvod sa kolonama zaduženje/odobrenje", () => {
    const csv = [
      "Račun;123-456",
      "Datum knjiženja;Opis;Zaduženje;Odobrenje",
      '05.12.2026;"MAXI NOVI SAD";1.250,50;',
      "06.12.2026;PLATA;;120.000,00",
      "nevažeći red;;;",
    ].join("\n");
    expect(parseCsv(csv)).toEqual([
      { date: "2026-12-05", description: "MAXI NOVI SAD", amount: 1250.5, type: "EXPENSE" },
      { date: "2026-12-06", description: "PLATA", amount: 120000, type: "INCOME" },
    ]);
  });

  it("jedna kolona iznosa (negativan = trošak) i opcija invert", () => {
    const csv = "Date,Description,Amount\n2026-12-01,Netflix,-12.99\n2026-12-02,Salary,2000.00";
    expect(parseCsv(csv).map((r) => r.type)).toEqual(["EXPENSE", "INCOME"]);
    expect(parseCsv(csv, { invert: true }).map((r) => r.type)).toEqual(["INCOME", "EXPENSE"]);
  });

  it("baca grešku kad zaglavlje nije prepoznato", () => {
    expect(() => parseCsv("a;b;c\n1;2;3")).toThrow();
  });
});

describe("matchRule", () => {
  const rules = [
    { keyword: "maxi", categoryId: 1 },
    { keyword: "maxi gym", categoryId: 2 },
  ];
  it("poklapa bez obzira na velika slova", () => {
    expect(matchRule(rules, "MAXI Novi Sad")).toBe(1);
  });
  it("duža ključna reč ima prednost", () => {
    expect(matchRule(rules, "Maxi Gym članarina")).toBe(2);
  });
  it("vraća null kad nema poklapanja", () => {
    expect(matchRule(rules, "Teretana")).toBeNull();
  });
});

describe("datumi i prognoza", () => {
  it("daysInMonth", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
  it("prevMonth prelazi granicu godine", () => {
    expect(prevMonth("2027-01")).toBe("2026-12");
    expect(prevMonth("2026-12")).toBe("2026-11");
  });
  it("forecast", () => {
    expect(forecast(1000, 10, 30)).toBe(3000);
    expect(forecast(500, 0, 30)).toBe(500);
  });
  it("pctChange", () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(10, 0)).toBeNull();
  });
  it("monthRange", () => {
    const r = monthRange("2026-12")!;
    expect(r.gte.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(r.lt.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(monthRange("pogrešno")).toBeUndefined();
  });
});
