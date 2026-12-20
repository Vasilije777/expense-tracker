import { Router } from "express";
import { daysInMonth, forecast, pctChange, prevMonth } from "../lib/dates.js";
import { monthTotals } from "../lib/stats.js";
import { currentMonth, str } from "../lib/util.js";

export const insightsRouter = Router();

insightsRouter.get("/", async (req, res) => {
  const userId = res.locals.userId as number;
  const month = str(req.query.month) ?? currentMonth();
  if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Neispravan mesec" });

  const [cur, prev] = await Promise.all([monthTotals(userId, month), monthTotals(userId, prevMonth(month))]);

  const k = (id: number | null) => String(id);
  const prevMap = new Map(prev.byCategory.map((c) => [k(c.categoryId), c]));
  const curMap = new Map(cur.byCategory.map((c) => [k(c.categoryId), c]));

  const changes = [
    ...cur.byCategory.map((c) => {
      const previous = prevMap.get(k(c.categoryId))?.total ?? 0;
      return { name: c.name, current: c.total, previous, diffPct: pctChange(c.total, previous) };
    }),
    // kategorije u kojima se prošli mesec trošilo, a ovaj nije
    ...prev.byCategory
      .filter((c) => !curMap.has(k(c.categoryId)))
      .map((c) => ({ name: c.name, current: 0, previous: c.total, diffPct: -100 })),
  ]
    .sort((a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous))
    .slice(0, 6);

  const now = new Date();
  const [y, m] = month.split("-").map(Number);
  const isCurrent = month === currentMonth();

  res.json({
    month,
    expense: cur.expense,
    income: cur.income,
    prevExpense: prev.expense,
    expenseDiffPct: pctChange(cur.expense, prev.expense),
    forecast: isCurrent ? forecast(cur.expense, now.getUTCDate(), daysInMonth(y, m)) : null,
    changes,
  });
});
