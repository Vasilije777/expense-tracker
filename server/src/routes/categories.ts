import { Router } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const categoriesRouter = Router();

categoriesRouter.get("/", async (req: any, res, next) => {
  try {
    const userId = Number(req.userId ?? req.user?.id);
    const categories = await prisma.category.findMany({
      where: { userId },
      orderBy: { name: "asc" },
    });
    res.json(categories);
  } catch (err) {
    next(err);
  }
});

categoriesRouter.post("/", async (req: any, res, next) => {
  try {
    const userId = Number(req.userId ?? req.user?.id);
    const name = String(req.body?.name ?? "").trim();
    const color =
      typeof req.body?.color === "string" && req.body.color.trim()
        ? req.body.color.trim()
        : "#6b7280";

    if (!name) {
      return res.status(400).json({ error: "Naziv kategorije je obavezan." });
    }

    const existing = await prisma.category.findFirst({
      where: { userId, name },
    });
    if (existing) return res.status(200).json(existing);

    const created = await prisma.category.create({
      data: { userId, name, color },
    });
    res.status(201).json(created);
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "Kategorija već postoji." });
    }
    next(err);
  }
});