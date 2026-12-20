import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "./db.js";

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET nije podešen u .env");
  return s;
};

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Niste prijavljeni" });
  try {
    const payload = jwt.verify(header.slice(7), secret()) as { userId: number };
    res.locals.userId = payload.userId;
    next();
  } catch {
    res.status(401).json({ error: "Nevažeći token" });
  }
}

const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Lozinka mora imati bar 8 karaktera"),
});

// Podrazumevane kategorije i pravila koji se prprave pri registraciji
const DEFAULTS: { name: string; color: string; keywords: string[] }[] = [
  { name: "Namirnice", color: "#22c55e", keywords: ["maxi", "idea", "lidl", "roda", "univerexport", "dis"] },
  { name: "Računi", color: "#3b82f6", keywords: ["eps", "infostan", "telekom", "mts", "yettel", "a1"] },
  { name: "Prevoz", color: "#f59e0b", keywords: ["nis", "gorivo", "taxi", "gspns", "autobus"] },
  { name: "Restorani i kafići", color: "#ef4444", keywords: ["wolt", "donesi", "kafe", "restoran", "pekara"] },
  { name: "Zabava", color: "#a855f7", keywords: ["netflix", "spotify", "bioskop", "steam"] },
  { name: "Ostalo", color: "#6b7280", keywords: [] },
];

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { email, password } = parsed.data;

  if (await prisma.user.findUnique({ where: { email } })) {
    return res.status(409).json({ error: "Nalog sa tim e-mailom već postoji" });
  }

  const user = await prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(password, 10) },
  });

  for (const d of DEFAULTS) {
    const cat = await prisma.category.create({ data: { userId: user.id, name: d.name, color: d.color } });
    if (d.keywords.length) {
      await prisma.rule.createMany({
        data: d.keywords.map((keyword) => ({ userId: user.id, keyword, categoryId: cat.id })),
      });
    }
  }

  const token = jwt.sign({ userId: user.id }, secret(), { expiresIn: "7d" });
  res.status(201).json({ token });
});

authRouter.post("/login", async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Pogrešan e-mail ili lozinka" });
  }

  const token = jwt.sign({ userId: user.id }, secret(), { expiresIn: "7d" });
  res.json({ token });
});
