import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";

export const goalsRouter = Router();

const serialize = (g: { id: number; name: string; target: unknown; saved: unknown; deadline: Date | null }) => ({
  id: g.id,
  name: g.name,
  target: Number(g.target),
  saved: Number(g.saved),
  deadline: g.deadline ? g.deadline.toISOString().slice(0, 10) : null,
});

goalsRouter.get("/", async (_req, res) => {
  const goals = await prisma.goal.findMany({ where: { userId: res.locals.userId }, orderBy: { createdAt: "asc" } });
  res.json(goals.map(serialize));
});

const createBody = z.object({
  name: z.string().min(1).max(100),
  target: z.number().positive(),
  deadline: z.string().nullable().optional(),
});

goalsRouter.post("/", async (req, res) => {
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { name, target, deadline } = parsed.data;
  const goal = await prisma.goal.create({
    data: { userId: res.locals.userId, name, target, deadline: deadline ? new Date(deadline) : null },
  });
  res.status(201).json(serialize(goal));
});

// addAmount dodaje (ili oduzima, ako je negativan) iznos na ušteđevinu
const patchBody = z.object({ addAmount: z.number().optional(), name: z.string().min(1).max(100).optional(), target: z.number().positive().optional() });

goalsRouter.patch("/:id", async (req, res) => {
  const parsed = patchBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { addAmount, ...rest } = parsed.data;
  const id = Number(req.params.id);

  const result = await prisma.goal.updateMany({
    where: { id, userId: res.locals.userId },
    data: { ...rest, ...(addAmount !== undefined && { saved: { increment: addAmount } }) },
  });
  if (result.count === 0) return res.status(404).json({ error: "Cilj ne postoji" });
  res.json(serialize((await prisma.goal.findUnique({ where: { id } }))!));
});

goalsRouter.delete("/:id", async (req, res) => {
  await prisma.goal.deleteMany({ where: { id: Number(req.params.id), userId: res.locals.userId } });
  res.status(204).end();
});
