import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { categorize } from "../categorize.js";

export const transactionsRouter = Router();

// "2026-12" -> [1. dec, 1. jan)
function monthRange(month?: string) {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return undefined;
  const [y, m] = month.split("-").map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
}

transactionsRouter.get("/", async (req, res) => {
  const date = monthRange(req.query.month as string | undefined);
  const items = await prisma.transaction.findMany({
    where: { userId: res.locals.userId, ...(date && { date }) },
    include: { category: true },
    orderBy: { date: "desc" },
  });
  res.json(items);
});

// Mora da stoji pre "/:id" rute
transactionsRouter.get("/summary", async (req, res) => {
  const date = monthRange(req.query.month as string | undefined);
  const groups = await prisma.transaction.groupBy({
    by: ["categoryId"],
    where: { userId: res.locals.userId, ...(date && { date }) },
    _sum: { amount: true },
  });
  const categories = await prisma.category.findMany({ where: { userId: res.locals.userId } });

  const result = groups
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

  res.json({ total: result.reduce((s, r) => s + r.total, 0), byCategory: result });
});

const createBody = z.object({
  amount: z.number().positive(),
  description: z.string().min(1).max(255),
  date: z.string(), // ISO datum, npr. "2026-12-20"
  categoryId: z.number().int().nullable().optional(),
});

transactionsRouter.post("/", async (req, res) => {
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { amount, description, date, categoryId } = parsed.data;
  const userId = res.locals.userId as number;

  // Ako kategorija nije zadata, pokušaj automatski preko pravila
  const finalCategoryId = categoryId ?? (await categorize(userId, description));

  const tx = await prisma.transaction.create({
    data: { userId, amount, description, date: new Date(date), categoryId: finalCategoryId },
    include: { category: true },
  });
  res.status(201).json(tx);
});

const patchBody = createBody.partial();

transactionsRouter.patch("/:id", async (req, res) => {
  const parsed = patchBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { date, ...rest } = parsed.data;

  const result = await prisma.transaction.updateMany({
    where: { id: Number(req.params.id), userId: res.locals.userId },
    data: { ...rest, ...(date && { date: new Date(date) }) },
  });
  if (result.count === 0) return res.status(404).json({ error: "Trošak ne postoji" });
  res.json(await prisma.transaction.findUnique({ where: { id: Number(req.params.id) }, include: { category: true } }));
});

transactionsRouter.delete("/:id", async (req, res) => {
  await prisma.transaction.deleteMany({ where: { id: Number(req.params.id), userId: res.locals.userId } });
  res.status(204).end();
});
