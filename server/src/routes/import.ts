import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { parseCsv } from "../lib/csv.js";
import { matchRule } from "../lib/rules.js";

export const importRouter = Router();

const key = (date: string, description: string, amount: number, type: string) =>
  `${date}|${description.toLowerCase()}|${amount.toFixed(2)}|${type}`;

async function existingKeys(userId: number, dates: string[]) {
  const sorted = [...dates].sort();
  const from = new Date(sorted[0]);
  const to = new Date(sorted[sorted.length - 1]);
  to.setUTCDate(to.getUTCDate() + 1);
  const existing = await prisma.transaction.findMany({
    where: { userId, date: { gte: from, lt: to } },
    select: { date: true, description: true, amount: true, type: true },
  });
  return new Set(existing.map((t) => key(t.date.toISOString().slice(0, 10), t.description, Number(t.amount), t.type)));
}

importRouter.post("/preview", async (req, res) => {
  const parsed = z.object({ csv: z.string().min(1), invert: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Nedostaje sadržaj fajla" });
  const userId = res.locals.userId as number;

  let rows;
  try {
    rows = parseCsv(parsed.data.csv, { invert: parsed.data.invert });
  } catch (e) {
    return res.status(400).json({ error: (e as Error).message });
  }
  if (rows.length === 0) return res.status(400).json({ error: "U fajlu nema prepoznatih transakcija" });
  if (rows.length > 5000) return res.status(400).json({ error: "Najviše 5000 redova odjednom" });

  const [rules, keys] = await Promise.all([
    prisma.rule.findMany({ where: { userId } }),
    existingKeys(userId, rows.map((r) => r.date)),
  ]);

  res.json(
    rows.map((r) => ({
      ...r,
      categoryId: r.type === "EXPENSE" ? matchRule(rules, r.description) : null,
      duplicate: keys.has(key(r.date, r.description, r.amount, r.type)),
    })),
  );
});

const commitBody = z.object({
  rows: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().min(1).max(255),
        amount: z.number().positive(),
        type: z.enum(["EXPENSE", "INCOME"]),
        categoryId: z.number().int().nullable().optional(),
      }),
    )
    .min(1)
    .max(5000),
});

importRouter.post("/commit", async (req, res) => {
  const parsed = commitBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const userId = res.locals.userId as number;
  const { rows } = parsed.data;

  const [keys, cats] = await Promise.all([
    existingKeys(userId, rows.map((r) => r.date)),
    prisma.category.findMany({ where: { userId }, select: { id: true } }),
  ]);
  const validCats = new Set(cats.map((c) => c.id));

  const fresh = rows.filter((r) => !keys.has(key(r.date, r.description, r.amount, r.type)));
  if (fresh.length) {
    await prisma.transaction.createMany({
      data: fresh.map((r) => ({
        userId,
        date: new Date(r.date),
        description: r.description,
        amount: r.amount,
        type: r.type,
        categoryId: r.categoryId && validCats.has(r.categoryId) ? r.categoryId : null,
      })),
    });
  }
  res.json({ imported: fresh.length, skipped: rows.length - fresh.length });
});
