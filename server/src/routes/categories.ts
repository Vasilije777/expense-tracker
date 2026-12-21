import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";

export const categoriesRouter = Router();

const body = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().trim().optional(),
});

categoriesRouter.get("/", async (_req, res) => {
  const userId = Number(res.locals.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ error: "Neautorizovan pristup" });
  }

  try {
    const categories = await prisma.category.findMany({
      where: { userId },
      orderBy: { name: "asc" },
    });
    res.json(categories);
  } catch {
    res.status(500).json({ error: "Greška pri učitavanju kategorija" });
  }
});

categoriesRouter.post("/", async (req, res) => {
  const userId = Number(res.locals.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ error: "Neautorizovan pristup" });
  }

  const parsed = body.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }

  try {
    const cat = await prisma.category.create({
      data: {
        name: parsed.data.name,
        ...(parsed.data.color ? { color: parsed.data.color } : {}),
        userId,
      },
    });
    res.status(201).json(cat);
  } catch {
    res.status(409).json({ error: "Kategorija sa tim imenom već postoji" });
  }
});