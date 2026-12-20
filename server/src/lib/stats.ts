import { prisma } from "../db.js";
import { monthRange } from "./dates.js";

export interface CategoryTotal {
  categoryId: number | null;
  name: string;
  color: string;
  total: number;
}

/** Ukupna potrošnja po kategorijama i ukupan prihod za mesec. */
export async function monthTotals(userId: number, month: string) {
  const date = monthRange(month);
  const base = { userId, ...(date && { date }) };

  const [groups, incomeAgg, categories] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { ...base, type: "EXPENSE" },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({ where: { ...base, type: "INCOME" }, _sum: { amount: true } }),
    prisma.category.findMany({ where: { userId } }),
  ]);

  const byCategory: CategoryTotal[] = groups
    .map((g) => {
      const cat = categories.find((c) => c.id === g.categoryId);
      return {
        categoryId: g.categoryId,
        name: cat?.name ?? "Bez kategorije",
        color: cat?.color ?? "#9ca3af",
        total: Number(g._sum.amount ?? 0),
      };
    })
    .sort((a, b) => b.total - a.total);

  return {
    byCategory,
    expense: byCategory.reduce((s, c) => s + c.total, 0),
    income: Number(incomeAgg._sum.amount ?? 0),
  };
}
