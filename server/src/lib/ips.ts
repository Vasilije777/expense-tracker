/**
 * NBS IPS QR ("Instant plaćanja"): tekst koji se pretvara u QR kod za mobilno bankarstvo u Srbiji.
 * Važi samo za RSD i račune u formatu 18 cifara (npr. 160-0000000000000-00).
 */
export function normalizeAccount(raw: string): string | null {
  const s = raw.trim();
  const dashed = s.match(/^(\d{3})\s*-\s*(\d{1,13})\s*-\s*(\d{2})$/);
  if (dashed) return dashed[1] + dashed[2].padStart(13, "0") + dashed[3];
  const digits = s.replace(/[\s-]/g, "");
  return /^\d{18}$/.test(digits) ? digits : null;
}

const clean = (s: string, max: number) => s.replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function buildIpsQr(o: { account: string; name: string; cents: number; currency: string; purpose: string }): string | null {
  if (o.currency !== "RSD" || o.cents <= 0) return null;
  const account = normalizeAccount(o.account);
  const name = clean(o.name, 70);
  if (!account || !name) return null;
  const amount = (o.cents / 100).toFixed(2).replace(".", ",");
  return `K:PR|V:01|C:1|R:${account}|N:${name}|I:RSD${amount}|SF:289|S:${clean(o.purpose, 35)}`;
}
