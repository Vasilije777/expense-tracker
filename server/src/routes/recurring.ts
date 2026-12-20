import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { daysInMonth } from "../lib/dates.js";
import { currentMonth } from "../lib/util.js";

export const recurringRouter = Router();

recurringRouter.get("/", async (_req, res) => {
  const items = await prisma.recurring.findMany({
    where: { userId: res.locals.userId },
    include: { category: true },
    orderBy: { dayOfMonth: "asc" },
  });
  res.json(items);
});

const body = z.object({
  description: z.string().min(1).max(255),
  amount: z.number().positive(),
  type: z.enum(["EXPENSE", "INCOME"]).optional(),
  categoryId: z.number().int().nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(31),
});

recurringRouter.post("/", async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const item = await prisma.recurring.create({
    data: { ...parsed.data, type: parsed.data.type ?? "EXPENSE", userId: res.locals.userId },
  });
  res.status(201).json(item);
});

recurringRouter.delete("/:id", async (req, res) => {
  await prisma.recurring.deleteMany({ where: { id: Number(req.params.id), userId: res.locals.userId } });
  res.status(204).end();
});

/**
 * Dodaje transakcije ponavljajućih stavki za tekući mesec (jednom po mesecu).
 * Klijent ovo poziva pri otvaranju aplikacije. Meseci u kojima aplikacija nije
 * otvarana se ne nadoknađuju.
 */
recurringRouter.post("/run", async (_req, res) => {
  const userId = res.locals.userId as number;
  const now = new Date();
  const ym = currentMonth();
  const [y, m] = ym.split("-").map(Number);

  const items = await prisma.recurring.findMany({ where: { userId } });
  let created = 0;
  for (const r of items) {
    if (r.lastRunMonth === ym) continue;
    const day = Math.min(r.dayOfMonth, daysInMonth(y, m));
    if (now.getUTCDate() < day) continue;
    await prisma.$transaction([
      prisma.transaction.create({
        data: {
          userId,
          amount: r.amount,
          description: r.description,
          type: r.type,
          categoryId: r.categoryId,
          date: new Date(Date.UTC(y, m - 1, day)),
        },
      }),
      prisma.recurring.update({ where: { id: r.id }, data: { lastRunMonth: ym } }),
    ]);
    created++;
  }
  res.json({ created });
});
