# MediCueQ — Hospital Token & Queue System

MediCueQ uses **Prisma ORM** with **PostgreSQL** so your application code is completely database-portable. You can run it on **Supabase**, **Neon**, **Railway**, **AWS RDS**, or **local PostgreSQL** simply by changing `DATABASE_URL` in `.env` — no application code changes required.

## Quick Setup (PostgreSQL / Supabase)

1. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Set `DATABASE_URL` in `.env` to your PostgreSQL connection string (Supabase, Neon, Railway, RDS, or local Postgres).
   - For **Supabase**, copy the **Transaction Pooler** connection string into `DATABASE_URL`.
3. Push the schema and seed sample hospital data:
   ```powershell
   npm run db:push
   npm run db:seed
   ```
4. Start the app:
   ```powershell
   npm run dev
   ```

## Switching Databases Later

- **Moving to another PostgreSQL host (e.g. Supabase → Neon or AWS RDS):**  
  Update `DATABASE_URL` in `.env` and run `npm run db:push` (and optionally `npm run db:seed`). Zero code changes needed.
- **Switching to another SQL engine (e.g. MySQL, SQLite, SQL Server):**  
  Change `provider` in `prisma/schema.prisma`, update `DATABASE_URL` in `.env`, and run `npm run db:generate` followed by `npm run db:push`.

## Views

| Route | Role |
| --- | --- |
| `/` | Live hospital pulse & view switcher |
| `/kiosk` | Reception & token kiosk with printable slip |
| `/console` | Doctor & staff cabin console |
| `/display` | High-contrast waiting-room TV board with chime |
| `/track` & `/track/[token]` | Patient mobile live status tracker |
| `/admin` | Admin dashboard (load, doctors, departments, demo reset) |
