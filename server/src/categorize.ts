import { prisma } from "./db.js";
import { matchRule } from "./lib/rules.js";

<<<<<<< HEAD
/**
 * Vraća id kategorije ako neko pravilo korisnika odgovara opisu, inače null.
 */
=======
>>>>>>> 679530c (Add budgets, goals, recurring transactions, CSV import, and AI assistant)
export async function categorize(userId: number, description: string): Promise<number | null> {
  const rules = await prisma.rule.findMany({ where: { userId } });
  return matchRule(rules, description);
}
