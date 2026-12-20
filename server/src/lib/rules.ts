export interface RuleLike {
  keyword: string;
  categoryId: number;
}

/** Vraća id kategorije čije pravilo odgovara opisu (duža ključna reč ima prednost). */
export function matchRule(rules: RuleLike[], description: string): number | null {
  const text = description.toLowerCase();
  const match = rules
    .filter((r) => r.keyword && text.includes(r.keyword.toLowerCase()))
    .sort((a, b) => b.keyword.length - a.keyword.length)[0];
  return match ? match.categoryId : null;
}
