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

- Online orders go PLACED, ACCEPTED, PREPARING, READY, COLLECTED. At pickup, staff use the four-digit PIN shown in the customer's app. Walk-in orders start at PREPARING and use the receipt token or assigned call number.
- Staff enter a reason when rejecting or cancelling a customer's order. The mobile app displays it.
- New sign-ups must verify their email before ordering. Configure Supabase Auth or SMTP to send the message.
- Staff set opening hours on the Settings page.

## Cafeteria staff workflow

- **Live orders** combines app and counter orders. **Approve & print** accepts a pending app order and opens the kitchen receipt in the browser print dialog.
- **Counter billing** creates dine-in orders using current menu prices and stock. Choose card, UPI, or cash in the payment picker. For cash, enter the amount received to see the change to return. Select **Create bill & print** to put the ticket in the Preparing queue. The app records the tender and does not charge a card or transfer money.
- Enter an optional **Call number** from 1 to 999 for a walk-in order. It appears on the receipt and queue, and staff can use it at collection. An active number becomes available again when its order is collected or cancelled.
- **Latest 10 orders** shows both channels beside the bill on wide screens. Open a ticket to review its items. Pending online orders can be accepted and printed or rejected from either view.
- Select the receipt printer and its 58 mm or 80 mm roll size in the browser print dialog. Disable browser headers and footers. The receipt is sized to fit a 58 mm roll and can be reprinted from the live order, the counter's last bill, or collected-order history. Silent printing requires a managed kiosk or printer configuration.

To add the four demo users without resetting a demo database, set a private `DEMO_PASSWORD` of at least 16 characters in the terminal environment. On the Supabase Docker stack, run:

```sh
docker compose --env-file .env.supabase.local -f compose.supabase.yaml run --rm -e DEMO_PASSWORD migrate ./node_modules/.bin/tsx prisma/seed-demo-accounts.ts --with-menu
```

This adds the demo email addresses listed above with your chosen password and leaves existing accounts untouched. The optional menu flag adds the sample dishes without overwriting previously seeded dishes. Use these accounts for testing and remove or deactivate them before a public rollout.

## Tests

`cd backend && npm test` needs a seeded, disposable database.
