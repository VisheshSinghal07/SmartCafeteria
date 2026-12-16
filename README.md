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
