import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { categorize } from "../categorize.js";
import { str } from "../lib/util.js";
import { monthRange } from "../lib/dates.js";
import { monthTotals } from "../lib/stats.js";

export const transactionsRouter = Router();

function buildWhere(userId: number, q: Record<string, unknown>): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { userId };

  const date = monthRange(str(q.month));
  if (date) where.date = date;

  const text = str(q.q);
  if (text) where.description = { contains: text };

  const cat = str(q.categoryId);
  if (cat === "none") where.categoryId = null;
  else if (cat && /^\d+$/.test(cat)) where.categoryId = Number(cat);

  const type = str(q.type);
  if (type === "EXPENSE" || type === "INCOME") where.type = type;

  const amount: { gte?: number; lte?: number } = {};
  const min = str(q.min);
  const max = str(q.max);
  if (min !== undefined && !Number.isNaN(Number(min))) amount.gte = Number(min);
  if (max !== undefined && !Number.isNaN(Number(max))) amount.lte = Number(max);
  if (Object.keys(amount).length) where.amount = amount;

  return where;
}

transactionsRouter.get("/", async (req, res) => {
  const items = await prisma.transaction.findMany({
    where: buildWhere(res.locals.userId, req.query),
    include: { category: true },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  res.json(items);
});

// Statične rute moraju pre "/:id"
transactionsRouter.get("/summary", async (req, res) => {
  const month = str(req.query.month) ?? "";
  const { byCategory, expense, income } = await monthTotals(res.locals.userId, month);
  res.json({
    total: expense, // zadržano radi kompatibilnosti
    expense,
    income,
    balance: income - expense,
    savingsRate: income > 0 ? ((income - expense) / income) * 100 : null,
    byCategory,
  });
});

transactionsRouter.get("/export.csv", async (req, res) => {
  const items = await prisma.transaction.findMany({
    where: buildWhere(res.locals.userId, req.query),
    include: { category: true },
    orderBy: { date: "asc" },
  });
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [
    "Datum;Opis;Kategorija;Tip;Iznos",
    ...items.map((t) =>
      [
        t.date.toISOString().slice(0, 10),
        esc(t.description),
        esc(t.category?.name ?? ""),
        t.type === "INCOME" ? "Prihod" : "Trošak",
        Number(t.amount).toFixed(2).replace(".", ","),
      ].join(";"),
    ),
  ];
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="troskovi.csv"');
  res.send("\uFEFF" + lines.join("\n"));
});

const txType = z.enum(["EXPENSE", "INCOME"]);
const createBody = z.object({
  amount: z.number().positive(),
  description: z.string().min(1).max(255),
  date: z.string(),
  type: txType.optional(),
  categoryId: z.number().int().nullable().optional(),
});

transactionsRouter.post("/", async (req, res) => {
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { amount, description, date, categoryId } = parsed.data;
  const type = parsed.data.type ?? "EXPENSE";
  const userId = res.locals.userId as number;

  const finalCategoryId =
    categoryId !== undefined ? categoryId : type === "EXPENSE" ? await categorize(userId, description) : null;

  const tx = await prisma.transaction.create({
    data: { userId, amount, description, date: new Date(date), type, categoryId: finalCategoryId },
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
  if (result.count === 0) return res.status(404).json({ error: "Transakcija ne postoji" });
  res.json(await prisma.transaction.findUnique({ where: { id: Number(req.params.id) }, include: { category: true } }));
});

transactionsRouter.delete("/:id", async (req, res) => {
  await prisma.transaction.deleteMany({ where: { id: Number(req.params.id), userId: res.locals.userId } });
  res.status(204).end();
});
