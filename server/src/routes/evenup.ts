import { NextFunction, Request, Response, Router } from "express";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../auth.js";
import { categorize } from "../categorize.js";
import { CURRENCIES, computeGroupState, fromCents, hasMaxTwoDecimals, Share, splitEqual, toCents } from "../lib/evenup.js";
import { buildIpsQr } from "../lib/ips.js";

/**
 * EvenUp: deljene grupe troškova.
 * Pristup grupi je preko tajnog linka (shareToken): ko ima link, može da gleda i unosi troškove, bez naloga.
 * Pravljenje grupe, uvezivanje člana sa nalogom i uvoz udela u lične Troškove traže prijavu.
 */
export const evenupRouter = Router();

const MAX_MEMBERS = 20;
const MAX_EXPENSES = 2000;
const MAX_AMOUNT = 100_000_000;

// ---------------------------------------------------------------- pomoćne funkcije

/** Ako stigne ispravan JWT, upiše userId; gost prolazi bez njega. */
function optionalAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ") && process.env.JWT_SECRET) {
    try {
      res.locals.userId = (jwt.verify(h.slice(7), process.env.JWT_SECRET) as { userId: number }).userId;
    } catch {
      /* nevažeći token: tretira se kao gost */
    }
  }
  next();
}

/** Jednostavno ograničenje broja upisa (po IP adresi i grupi) protiv spama na javnim rutama. */
const hits = new Map<string, { count: number; reset: number }>();
function limit(max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    const key = `${req.ip}|${req.params.token ?? ""}`;
    const h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, { count: 1, reset: now + windowMs });
    else if (++h.count > max) return res.status(429).json({ error: "Previše zahteva, pokušaj ponovo za nekoliko minuta" });
    next();
  };
}
const guestWrite = limit(60, 10 * 60 * 1000);

const groupInclude = {
  members: { orderBy: { id: "asc" as const } },
  expenses: { include: { splits: true }, orderBy: [{ date: "desc" as const }, { id: "desc" as const }] },
  settlements: { orderBy: { id: "desc" as const } },
};
const loadGroup = (token: string) => prisma.expenseGroup.findUnique({ where: { shareToken: token }, include: groupInclude });
type LoadedGroup = NonNullable<Awaited<ReturnType<typeof loadGroup>>>;

const day = (d: Date) => d.toISOString().slice(0, 10);

function buildState(g: LoadedGroup, userId?: number) {
  const state = computeGroupState(
    g.members.map((m) => m.id),
    g.expenses.map((e) => ({
      currency: e.currency,
      amountCents: toCents(Number(e.amount)),
      paidById: e.paidById,
      shares: e.splits.map((s) => ({ memberId: s.memberId, cents: toCents(Number(s.share)) })),
    })),
    g.settlements.map((s) => ({ currency: s.currency, fromId: s.fromId, toId: s.toId, cents: toCents(Number(s.amount)) })),
  );
  const byId = new Map<number, LoadedGroup["members"][number]>(g.members.map((m) => [m.id, m]));
  const me = userId ? g.members.find((m) => m.userId === userId) : undefined;

  return {
    group: { id: g.id, name: g.name, currency: g.currency, shareToken: g.shareToken, isOwner: !!userId && g.createdById === userId },
    members: g.members.map((m) => ({ id: m.id, name: m.name, bankAccount: m.bankAccount, claimed: m.userId !== null })),
    myMemberId: me?.id ?? null,
    expenses: g.expenses.map((e) => ({
      id: e.id,
      title: e.title,
      amount: Number(e.amount),
      currency: e.currency,
      paidById: e.paidById,
      date: day(e.date),
      splits: e.splits.map((s) => ({ memberId: s.memberId, share: Number(s.share), imported: s.importedAt !== null })),
    })),
    settlements: g.settlements.map((s) => ({
      id: s.id, fromId: s.fromId, toId: s.toId, amount: Number(s.amount), currency: s.currency, createdAt: s.createdAt.toISOString(),
    })),
    balances: state.map((cur) => ({
      currency: cur.currency,
      balances: cur.balances.map((b) => ({ memberId: b.memberId, amount: fromCents(b.cents) })),
      transfers: cur.transfers.map((t) => {
        const to = byId.get(t.toId);
        return {
          fromId: t.fromId,
          toId: t.toId,
          amount: fromCents(t.cents),
          ipsQr: to?.bankAccount
            ? buildIpsQr({ account: to.bankAccount, name: to.name, cents: t.cents, currency: cur.currency, purpose: `EvenUp ${g.name}` })
            : null,
        };
      }),
    })),
  };
}

async function withGroup(req: Request, res: Response): Promise<LoadedGroup | null> {
  const g = await loadGroup(String(req.params.token));
  if (!g) res.status(404).json({ error: "Grupa ne postoji" });
  return g;
}

// ---------------------------------------------------------------- prijavljeni korisnik

const createBody = z.object({
  name: z.string().trim().min(1).max(80),
  currency: z.enum(CURRENCIES).default("RSD"),
  members: z
    .array(z.object({ name: z.string().trim().min(1).max(60), bankAccount: z.string().trim().max(40).optional() }))
    .min(2, "Grupa mora imati bar dva člana")
    .max(MAX_MEMBERS),
  myMemberIndex: z.number().int().min(0).optional(),
});

evenupRouter.post("/groups", requireAuth, async (req, res) => {
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { name, currency, members, myMemberIndex } = parsed.data;
  if (myMemberIndex !== undefined && myMemberIndex >= members.length) return res.status(400).json({ error: "Neispravan izbor člana" });
  const userId = res.locals.userId as number;

  const group = await prisma.expenseGroup.create({
    data: {
      name,
      currency,
      shareToken: crypto.randomBytes(16).toString("base64url"), // 128 bita, ne može da se pogodi
      createdById: userId,
      members: {
        create: members.map((m, i) => ({ name: m.name, bankAccount: m.bankAccount || null, userId: i === myMemberIndex ? userId : null })),
      },
    },
  });
  res.status(201).json({ id: group.id, name: group.name, shareToken: group.shareToken });
});

evenupRouter.get("/groups", requireAuth, async (_req, res) => {
  const userId = res.locals.userId as number;
  const groups = await prisma.expenseGroup.findMany({
    where: { OR: [{ createdById: userId }, { members: { some: { userId } } }] },
    include: { _count: { select: { members: true, expenses: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(
    groups.map((g) => ({
      id: g.id, name: g.name, currency: g.currency, shareToken: g.shareToken,
      memberCount: g._count.members, expenseCount: g._count.expenses, createdAt: g.createdAt.toISOString(),
    })),
  );
});

evenupRouter.delete("/groups/:token", requireAuth, async (req, res) => {
  const result = await prisma.expenseGroup.deleteMany({ where: { shareToken: String(req.params.token), createdById: res.locals.userId } });
  if (result.count === 0) return res.status(404).json({ error: "Grupa ne postoji ili je nisi ti napravio" });
  res.status(204).end();
});

// Poveži člana grupe sa svojim nalogom ("to sam ja")
evenupRouter.post("/groups/:token/claim", requireAuth, async (req, res) => {
  const parsed = z.object({ memberId: z.number().int() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Izaberi člana" });
  const userId = res.locals.userId as number;
  const g = await withGroup(req, res);
  if (!g) return;
  if (g.members.some((m) => m.userId === userId)) return res.status(409).json({ error: "Već si povezan sa članom ove grupe" });
  const member = g.members.find((m) => m.id === parsed.data.memberId);
  if (!member) return res.status(404).json({ error: "Član ne postoji" });
  if (member.userId !== null) return res.status(409).json({ error: "Taj član je već povezan sa drugim nalogom" });
  await prisma.groupMember.update({ where: { id: member.id }, data: { userId } });
  res.json({ ok: true });
});

/**
 * Uvozi tvoj udeo iz grupnih računa u lične Troškove (samo kad ti to tražiš).
 * Uvoze se samo računi u RSD, jer lični Troškovi nemaju valute; svaki udeo se uvozi najviše jednom.
 */
evenupRouter.post("/groups/:token/import-share", requireAuth, async (req, res) => {
  const userId = res.locals.userId as number;
  const g = await withGroup(req, res);
  if (!g) return;
  const me = g.members.find((m) => m.userId === userId);
  if (!me) return res.status(400).json({ error: "Prvo izaberi koji član grupe si ti" });

  const pending = g.expenses.flatMap((e) =>
    e.splits.filter((s) => s.memberId === me.id && s.importedAt === null && Number(s.share) > 0).map((s) => ({ e, s })),
  );
  const importable = pending.filter((p) => p.e.currency === "RSD");

  let imported = 0;
  for (const { e, s } of importable) {
    const description = `EvenUp · ${g.name}: ${e.title}`.slice(0, 255);
    const categoryId = await categorize(userId, description);
    await prisma.$transaction([
      prisma.transaction.create({ data: { userId, amount: s.share, description, date: e.date, type: "EXPENSE", categoryId } }),
      prisma.expenseSplit.update({ where: { id: s.id }, data: { importedAt: new Date() } }),
    ]);
    imported++;
  }
  res.json({ imported, skippedOtherCurrency: pending.length - importable.length });
});

// ---------------------------------------------------------------- gostujući pristup (preko linka)

evenupRouter.get("/groups/:token", optionalAuth, async (req, res) => {
  const g = await withGroup(req, res);
  if (!g) return;
  res.json(buildState(g, res.locals.userId));
});

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const expenseBody = z
  .object({
    title: z.string().trim().min(1).max(100),
    amount: z.number().positive().max(MAX_AMOUNT),
    currency: z.enum(CURRENCIES).optional(),
    paidById: z.number().int(),
    date: dateStr.optional(),
    participantIds: z.array(z.number().int()).min(1).optional(), // jednaka podela
    shares: z.array(z.object({ memberId: z.number().int(), amount: z.number().positive() })).min(1).optional(), // tačni iznosi
  })
  .refine((b) => b.participantIds || b.shares, { message: "Izaberi učesnike računa" });

evenupRouter.post("/groups/:token/expenses", guestWrite, async (req, res) => {
  const parsed = expenseBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const b = parsed.data;
  if (!hasMaxTwoDecimals(b.amount)) return res.status(400).json({ error: "Iznos može imati najviše dve decimale" });

  const g = await withGroup(req, res);
  if (!g) return;
  if (g.expenses.length >= MAX_EXPENSES) return res.status(400).json({ error: "Grupa je dostigla najveći broj računa" });
  const ids = new Set(g.members.map((m) => m.id));
  if (!ids.has(b.paidById)) return res.status(400).json({ error: "Nepoznat član koji je platio" });

  const totalCents = toCents(b.amount);
  let shares: Share[];
  if (b.shares) {
    if (b.shares.some((s) => !ids.has(s.memberId) || !hasMaxTwoDecimals(s.amount))) return res.status(400).json({ error: "Neispravni iznosi učesnika" });
    if (new Set(b.shares.map((s) => s.memberId)).size !== b.shares.length) return res.status(400).json({ error: "Učesnik je naveden više puta" });
    shares = b.shares.map((s) => ({ memberId: s.memberId, cents: toCents(s.amount) }));
    if (shares.reduce((a, s) => a + s.cents, 0) !== totalCents) return res.status(400).json({ error: "Zbir udela mora biti jednak iznosu računa" });
  } else {
    if (b.participantIds!.some((id) => !ids.has(id))) return res.status(400).json({ error: "Nepoznat učesnik" });
    shares = splitEqual(totalCents, b.participantIds!);
  }

  const expense = await prisma.groupExpense.create({
    data: {
      groupId: g.id,
      title: b.title,
      amount: b.amount,
      currency: b.currency ?? g.currency,
      paidById: b.paidById,
      date: new Date(b.date ?? day(new Date())),
      splits: { create: shares.map((s) => ({ memberId: s.memberId, share: fromCents(s.cents) })) },
    },
  });
  res.status(201).json({ id: expense.id });
});

evenupRouter.delete("/groups/:token/expenses/:id", guestWrite, async (req, res) => {
  const g = await withGroup(req, res);
  if (!g) return;
  await prisma.groupExpense.deleteMany({ where: { id: Number(req.params.id), groupId: g.id } });
  res.status(204).end();
});

const settleBody = z.object({
  fromId: z.number().int(),
  toId: z.number().int(),
  amount: z.number().positive().max(MAX_AMOUNT),
  currency: z.enum(CURRENCIES).optional(),
});

// Upisuje uplatu: dug između članova se smanjuje za taj iznos (potpuna uplata ga spušta na 0)
evenupRouter.post("/groups/:token/settle", guestWrite, async (req, res) => {
  const parsed = settleBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const b = parsed.data;
  if (b.fromId === b.toId) return res.status(400).json({ error: "Ne može se platiti samom sebi" });
  if (!hasMaxTwoDecimals(b.amount)) return res.status(400).json({ error: "Iznos može imati najviše dve decimale" });

  const g = await withGroup(req, res);
  if (!g) return;
  const ids = new Set(g.members.map((m) => m.id));
  if (!ids.has(b.fromId) || !ids.has(b.toId)) return res.status(400).json({ error: "Nepoznat član" });

  const s = await prisma.settlement.create({
    data: { groupId: g.id, fromId: b.fromId, toId: b.toId, amount: b.amount, currency: b.currency ?? g.currency },
  });
  res.status(201).json({ id: s.id });
});

evenupRouter.delete("/groups/:token/settlements/:id", guestWrite, async (req, res) => {
  const g = await withGroup(req, res);
  if (!g) return;
  await prisma.settlement.deleteMany({ where: { id: Number(req.params.id), groupId: g.id } });
  res.status(204).end();
});

evenupRouter.post("/groups/:token/members", guestWrite, async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(1).max(60), bankAccount: z.string().trim().max(40).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const g = await withGroup(req, res);
  if (!g) return;
  if (g.members.length >= MAX_MEMBERS) return res.status(400).json({ error: `Najviše ${MAX_MEMBERS} članova` });
  const m = await prisma.groupMember.create({ data: { groupId: g.id, name: parsed.data.name, bankAccount: parsed.data.bankAccount || null } });
  res.status(201).json({ id: m.id });
});

evenupRouter.patch("/groups/:token/members/:id", guestWrite, async (req, res) => {
  const parsed = z
    .object({ name: z.string().trim().min(1).max(60).optional(), bankAccount: z.string().trim().max(40).nullable().optional() })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const g = await withGroup(req, res);
  if (!g) return;
  const data = { ...(parsed.data.name !== undefined && { name: parsed.data.name }), ...(parsed.data.bankAccount !== undefined && { bankAccount: parsed.data.bankAccount || null }) };
  const r = await prisma.groupMember.updateMany({ where: { id: Number(req.params.id), groupId: g.id }, data });
  if (r.count === 0) return res.status(404).json({ error: "Član ne postoji" });
  res.json({ ok: true });
});
