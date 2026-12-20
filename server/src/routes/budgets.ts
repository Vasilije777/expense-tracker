import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { str } from "../lib/util.js";
import { monthRange } from "../lib/dates.js";

export const budgetsRouter = Router();

budgetsRouter.get("/", async (req, res) => {
  const userId = res.locals.userId as number;
  const date = monthRange(str(req.query.month));

  const [budgets, groups] = await Promise.all([
    prisma.budget.findMany({ where: { userId }, include: { category: true }, orderBy: { category: { name: "asc" } } }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", ...(date && { date }) },
      _sum: { amount: true },
    }),
  ]);
  const spent = new Map(groups.map((g) => [g.categoryId, Number(g._sum.amount ?? 0)]));

  res.json(
    budgets.map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      categoryName: b.category.name,
      limit: Number(b.monthlyLimit),
      spent: spent.get(b.categoryId) ?? 0,
    })),
  );
});

const body = z.object({ categoryId: z.number().int(), monthlyLimit: z.number().positive() });

// Postavlja (ili menja) limit za kategoriju
budgetsRouter.put("/", async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const userId = res.locals.userId as number;
  const { categoryId, monthlyLimit } = parsed.data;

  if (!(await prisma.category.findFirst({ where: { id: categoryId, userId } }))) {
    return res.status(404).json({ error: "Kategorija ne postoji" });
  }
  const budget = await prisma.budget.upsert({
    where: { userId_categoryId: { userId, categoryId } },
    update: { monthlyLimit },
    create: { userId, categoryId, monthlyLimit },
  });
  res.json({ id: budget.id });
});

budgetsRouter.delete("/:id", async (req, res) => {
  await prisma.budget.deleteMany({ where: { id: Number(req.params.id), userId: res.locals.userId } });
  res.status(204).end();
});
