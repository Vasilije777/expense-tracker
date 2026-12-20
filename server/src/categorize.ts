import { prisma } from "./db.js";
import { matchRule } from "./lib/rules.js";

/**
 * Vraca id kategorije ako neko pravilo korisnika odgovara opisu, inace null.
 */
export async function categorize(userId: number, description: string): Promise<number | null> {
  const rules = await prisma.rule.findMany({ where: { userId } });
  return matchRule(rules, description);
}
