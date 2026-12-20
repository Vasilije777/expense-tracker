# Praćenje troškova

Aplikacija za praćenje troškova koja automatski razvrstava potrošnju, pokazuje gde najviše trošiš i koliko možeš da uštediš.

**Stack:** React + TypeScript (Vite, Recharts), Node + Express + TypeScript, MySQL, Prisma, Vitest.

## Funkcije
- Prijava i registracija (JWT), podrazumevane kategorije i pravila za svakog korisnika
- Troškovi i prihodi, pretraga i filteri (opis, kategorija, tip, iznos), izvoz u CSV
- Automatsko razvrstavanje po pravilima (ključna reč → kategorija), uz ispravku i pravljenje novih pravila iz tabele
- Dashboard: prihod, potrošnja, preostalo, stopa štednje, grafikon po kategorijama
- Poređenje sa prošlim mesecom i prognoza potrošnje do kraja meseca
- Mesečni budžeti po kategoriji sa upozorenjem (80% i prekoračenje)
- Ciljevi štednje sa izračunom koliko treba odvajati mesečno
- Ponavljajuće stavke (kirija, pretplate, plata) koje se dodaju same
- Uvoz bankovnog izvoda (CSV): prepoznavanje kolona, formata brojeva i datuma, pregled pre uvoza, preskakanje duplikata
- AI asistent (opciono): saveti za uštedu, pitanja o troškovima, predlog kategorija

## Pokretanje

```bash
# 1. Baza
mysql -u root -p -e "CREATE DATABASE expense_tracker CHARACTER SET utf8mb4;"

# 2. Server
cd server
cp .env.example .env            # popuni DATABASE_URL i JWT_SECRET
npm install
npx prisma migrate dev --name features
npm run dev                     # http://localhost:4000

# 3. Klijent (u drugom terminalu)
cd client
npm install
npm run dev                     # http://localhost:5173
```

Testovi: `cd server && npm test`.

### AI funkcije
Dodaj `ANTHROPIC_API_KEY` u `server/.env` i restartuj server. Model se može promeniti preko `ANTHROPIC_MODEL`.
Bez ključa sve ostalo radi normalno, a AI tab javlja da nije podešen.

## Uvoz CSV izvoda
- Zaglavlje mora imati kolone kao što su *Datum*, *Opis/Svrha/Primalac* i *Iznos* ili *Zaduženje/Odobrenje*.
- Zaduženje = trošak, odobrenje = prihod. Za jednu kolonu iznosa: negativan = trošak (kvačica "obrni znak" menja to).
- Podržani su formati `1.234,56` i `1,234.56`, datumi `DD.MM.YYYY` i `YYYY-MM-DD`, kodiranje UTF-8 i Windows-1250.

## Deploy (okvirno)
- **Baza:** bilo koji MySQL (Railway, PlanetScale alternative, Aiven...).
- **Server** (Railway/Render): build `npm install && npm run build`, start `npx prisma migrate deploy && npm start`.
  Env: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` (adresa klijenta), opciono `ANTHROPIC_API_KEY`.
- **Klijent** (Vercel/Netlify): root `client/`, build `npm run build`, izlaz `dist`.
  Env: `VITE_API_URL` = adresa servera (bez `/api` na kraju).

## API (skraćeno)
`/api/auth/*`, `/api/categories`, `/api/rules`, `/api/transactions` (+ `/summary`, `/export.csv`), `/api/budgets`,
`/api/goals`, `/api/recurring` (+ `/run`), `/api/import/preview|commit`, `/api/insights`, `/api/ai/advice|ask|categorize`.

## Poznata ograničenja
- Jedna valuta (prikaz u RSD formatu).
- Ponavljajuće stavke se ne nadoknađuju za mesece u kojima aplikacija nije otvarana.
- Nema oporavka lozinke.
