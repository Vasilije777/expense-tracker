# Praćenje troškova

Aplikacija koja automatski razvrstava troškove po kategorijama i pokazuje gde najviše trošiš.

**Stack:** React + TypeScript (Vite), Node + Express + TypeScript, MySQL, Prisma.

## Pokretanje

### 1. Baza
Napravi praznu MySQL bazu:
```sql
CREATE DATABASE expense_tracker CHARACTER SET utf8mb4;
```

### 2. Server
```bash
cd server
cp .env.example .env      # popuni DATABASE_URL i JWT_SECRET
npm install
npx prisma migrate dev --name init
npm run dev               # http://localhost:4000
```

### 3. Klijent
```bash
cd client
npm install
npm run dev               # http://localhost:5173
```

## API

| Metod | Putanja | Opis |
|-------|---------|------|
| POST | /api/auth/register | registracija (pravi i podrazumevane kategorije i pravila) |
| POST | /api/auth/login | prijava, vraća JWT |
| GET | /api/categories | lista kategorija |
| POST | /api/categories | nova kategorija |
| GET | /api/transactions?month=2026-12 | lista troškova |
| POST | /api/transactions | novi trošak (ako nema categoryId, server ga sam razvrsta) |
| PATCH | /api/transactions/:id | izmena (npr. ispravka kategorije) |
| DELETE | /api/transactions/:id | brisanje |
| GET | /api/transactions/summary?month=2026-12 | ukupno po kategorijama |
| GET | /api/rules | pravila za razvrstavanje |
| POST | /api/rules | novo pravilo (keyword -> kategorija) |

## Sledeći koraci
1. Dashboard sa grafikonom (Recharts)
2. Mesečni budžeti po kategoriji
3. Uvoz CSV izvoda
4. AI kategorizacija za stavke koje nijedno pravilo ne pokriva
