import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";

export const categoriesRouter = Router();

categoriesRouter.get("/", async (_req, res) => {
  const categories = await prisma.category.findMany({
    where: { userId: res.locals.userId },
    orderBy: { name: "asc" },
  });
  res.json(categories);
});

const body = z.object({ name: z.string().min(1).max(50), color: z.string().optional() });

categoriesRouter.post("/", async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  try {
    const cat = await prisma.category.create({ data: { ...parsed.data, userId: res.locals.userId } });
    res.status(201).json(cat);
  } catch {
    res.status(409).json({ error: "Kategorija sa tim imenom već postoji" });
  }
});
