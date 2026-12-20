import { prisma } from "./db.js";

/**
 * Vraća id kategorije ako neko pravilo korisnika odgovara opisu, inače null.
 * Duže ključne reči imaju prednost (preciznije su).
 */
export async function categorize(userId: number, description: string): Promise<number | null> {
  const rules = await prisma.rule.findMany({ where: { userId } });
  const text = description.toLowerCase();

  const match = rules
    .filter((r) => text.includes(r.keyword.toLowerCase()))
    .sort((a, b) => b.keyword.length - a.keyword.length)[0];

  return match ? match.categoryId : null;
}
