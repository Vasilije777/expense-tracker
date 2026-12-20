import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";

export const rulesRouter = Router();

rulesRouter.get("/", async (_req, res) => {
  const rules = await prisma.rule.findMany({
    where: { userId: res.locals.userId },
    include: { category: true },
    orderBy: { keyword: "asc" },
  });
  res.json(rules);
});

const body = z.object({ keyword: z.string().min(1).max(100), categoryId: z.number().int() });

rulesRouter.post("/", async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const cat = await prisma.category.findFirst({
    where: { id: parsed.data.categoryId, userId: res.locals.userId },
  });
  if (!cat) return res.status(404).json({ error: "Kategorija ne postoji" });

  const rule = await prisma.rule.create({ data: { ...parsed.data, userId: res.locals.userId } });
  res.status(201).json(rule);
});

rulesRouter.delete("/:id", async (req, res) => {
  await prisma.rule.deleteMany({ where: { id: Number(req.params.id), userId: res.locals.userId } });
  res.status(204).end();
});
