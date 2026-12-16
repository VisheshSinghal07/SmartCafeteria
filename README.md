# Smart Cafeteria

Order-ahead cafeteria system, extracted from the Smart Campus project.

- `backend/`: Express, TypeScript, Prisma, PostgreSQL, Socket.io
- `web-dashboard/`: React dashboard for cafeteria staff and admins
- `mobile-app/`: Expo app for students and faculty

## Setup

Use a **new, empty database**. Do not point this at the Smart Campus database: the schema differs, and the seed script deletes data.

```bash
cd backend
npm install
cp .env.example .env      # set DATABASE_URL, DIRECT_URL, JWT_SECRET
npx prisma migrate deploy
npm run db:seed           # demo data; wipes the database first
npm run dev
```

The server runs on http://localhost:5001.

```bash
cd web-dashboard
npm install
npm run dev               # http://localhost:5173
```

```bash
cd mobile-app
npm install --legacy-peer-deps
npm start
```

Or run the backend and dashboard with Docker: copy `.env.homelab.example` to `.env`, fill it in, then `docker compose up -d --build --wait`.

## Deploy the web dashboard and API with Supabase

The root Dockerfile builds one application image. Express serves the web dashboard, REST API, and Socket.IO on the same origin. The Expo mobile app connects to that API separately.

1. Create or select a dedicated Supabase project. In **Connect**, select the **Session pooler** on port 5432. Copy `.env.supabase.example` to `.env.supabase.local` and fill in both database URLs, the project URL, its publishable key, and a generated JWT secret. The URLs in the example place the Prisma tables in the `smartcafeteria` schema. Keep that schema out of the Supabase Data API's exposed schema list.
2. Set `APP_BASE_URL` to the web dashboard's public origin, without a trailing slash. In Supabase **Authentication → URL Configuration**, use that origin as the Site URL and add its `/verify-email` URL to the allowed redirects. Enable the Email provider and Confirm Email. Configure Supabase custom SMTP to send confirmation emails to users outside the project team. The app's own SMTP settings handle password-reset email.
3. Start the deployment from the repository root.

```sh
docker compose --env-file .env.supabase.local -f compose.supabase.yaml up -d --build --wait
```

Compose applies the checked-in Prisma migrations before starting the dashboard and API. The stack keeps uploads in a named volume. At the default port, the dashboard is at `http://localhost:5001/`, the API is under `/api/v1`, and `/health` checks database connectivity. For remote hosting, forward HTTPS traffic and WebSocket upgrades for the same origin to the container's published port.

On a fresh deployment, register your first administrator through the mobile app and verify their email. Then promote only that account using the Supabase SQL Editor. Replace the sample address with the verified account's address.

```sql
UPDATE smartcafeteria.users
SET role = 'ADMIN'
WHERE email = 'admin@example.com' AND email_verified_at IS NOT NULL;
```

Sign in to the dashboard with that account. The demo seed is intended for disposable development databases and deletes existing application data.

## Demo accounts (password `Password@123`)

| Role | Email |
|---|---|
| Admin | `admin@smartcampus.edu` |
| Cafeteria staff | `cafeteria@smartcampus.edu` |
| Faculty | `faculty@smartcampus.edu` |
| Student | `student@smartcampus.edu` |

## Behaviour worth knowing

- Orders go PLACED, ACCEPTED, PREPARING, READY, COLLECTED. Staff mark an order collected with the customer's pickup token.
- New sign-ups must verify their email before ordering. Configure Supabase Auth or SMTP to send the message.
- Staff set opening hours on the Settings page.

## Tests

`cd backend && npm test` needs a seeded, disposable database.
