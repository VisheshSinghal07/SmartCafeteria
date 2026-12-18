# Smart Cafeteria: system design for 2,500 users, with security

Written against the code on `main` (commit 74e8115). The load figures come from a test run
on one laptop against a local database, so treat them as a floor for the app code only,
not as a promise for production.

## 1. What 2,500 users really means

Not everyone orders at once. A cafeteria has a lunch rush, so plan for the worst 15 minutes.

| Assumption | Number |
|---|---|
| Registered users | 2,500 |
| Using the app in the rush | ~40% = 1,000 |
| Orders in the 30-minute rush | ~800 (about 1 per 2 s) |
| Requests per user per minute (browsing, order status, refresh) | ~6 |
| **Peak API load** | **~100 requests/s** |
| Open live connections (WebSocket) | ~1,000 students + a few staff |

100 requests/s is about 10x less than what one server process handled in the test below.
**Load is not the main risk. A few specific weaknesses are** (section 4).

## 2. Architecture

```
 Phones (Expo)        Staff / admin panel (browser)
      \                    /
       HTTPS + WSS (TLS at the proxy)
                 |
        Reverse proxy / platform load balancer
          (TLS, HSTS, request size limit, per-IP flood limit)
                 |
     +-----------+-----------+
     |  API instance 1..N    |   Node + Express + Socket.io, stateless
     +-----------+-----------+
          |            |
   Redis (needed       Supabase Postgres (pooler)
   once N > 1:         orders, menu, users, audit
   socket fan-out,     + Supabase Auth (passwords)
   shared limits)      + object storage (menu photos)
```

Why this shape:
- **One API instance is enough for launch.** The server keeps no per-user state except two small
  caches (account state, 15 s). A second instance can be added behind a load balancer when needed.
- **Postgres is the single source of truth.** Orders are created in one transaction (stock
  check, stock decrement, order, items), so two students cannot buy the last portion.
- **Live updates are hints, not data.** Sockets send "orders changed"; clients refetch over REST,
  which re-checks permissions. A missed message is harmless (slow polling covers it).

## 3. Load test result (one process, local DB)

| Test | Throughput | p50 | p95 | Errors |
|---|---|---|---|---|
| Menu, 100 at once | 540 req/s | 164 ms | 285 ms | 0 |
| Menu, 400 at once | 660 req/s | 630 ms | 713 ms | 0 |
| My orders, 100 at once | 927 req/s | 105 ms | 138 ms | 0 |
| My orders, 400 at once | 919 req/s | 422 ms | 575 ms | 0 |
| **40 sign-ins at the same moment** | **11.7 s total** | | | 0 |

Reading it: browsing is fine, with a lot of headroom. **Sign-in is the weak spot**: each
sign-in uses about 0.3 s of CPU (password hashing in pure JavaScript), and while it runs it
blocks everyone else on that process. 500 people signing in during one minute would freeze
the server for over two minutes.

## 4. Gaps found, in order of importance

**Status: A, B, E and the PIN limit are fixed in code (not yet live). C, D and F need hosting changes.**

**A. One rate limit for the whole campus (high).**
`apiLimiter` allows 100 write requests per 15 minutes *per IP address*. On campus wifi, 2,500
students usually share one or a few public IPs, so the 101st order or cancel in 15 minutes is
refused for everybody. Fix: key the limit by signed-in user id (fall back to IP only before
sign-in), and raise it to something like 60 writes per minute per user.

**B. Sign-in stampede (high).** See section 3. Fix: switch `bcryptjs` to native `bcrypt` (about
10x faster and off the main thread), and rely on the 30-day refresh token so people rarely
sign in. With Supabase Auth active the password check happens at Supabase, so measure that
path before launch.

**C. Single-instance live connections (medium).** Socket.io rooms live in one process's memory.
With two API instances a student on instance 1 would not hear about an order handled on
instance 2. Fix before adding a second instance: Redis adapter for Socket.io.

**D. Menu photos on local disk (medium).** `STORAGE_DRIVER=local` loses photos on every
redeploy and breaks with more than one instance. Fix: set `STORAGE_DRIVER=s3` (Supabase Storage).

**E. Missing indexes for the common queries (medium, cheap).** Orders are filtered by user and
newest first, and by status and date, but only single-column indexes exist. Add
`@@index([userId, createdAt])`, `@@index([status, createdAt])` on `Order`, and
`@@index([userId, createdAt])` on `Notification`. A tiny table never feels this; 50,000+ orders will.

**F. Database connections (medium).** Every API instance opens its own Prisma pool. Always use
Supabase's pooler URL (already the case) and set `connection_limit` in `DATABASE_URL`
(about 10 per instance) so N instances never exceed the plan's connection cap.

**G. Order list size (low).** `getOrders` is paginated, good. Keep the staff board limited to active
orders plus the last day, as it is.

## 5. Security

### Already good
- Passwords never stored in plain text; Supabase Auth handles them (bcrypt, cost 12 locally).
- Short access token (1 h) plus rotating, hashed, revocable refresh tokens.
- Role and active status are re-read from the database (15 s cache), so deactivating an account
  or changing a role takes effect almost immediately, including on live connections.
- Account lockout after 5 wrong passwords, 15 minutes; login limiter per IP and email;
  same error for unknown email and wrong password.
- Production refuses to start without `JWT_SECRET` and `CORS_ORIGINS`.
- Input validated with zod on every route; Helmet headers; JSON body limited to 1 MB;
  uploads limited by type and size.
- Sockets need a valid token; room membership is decided by the server, never the client.
- Audit log of sensitive actions; the staff panel and handover endpoints check roles on the server.
- Demo payments are off unless `DEMO_PAYMENTS=true`.

### To do before real users
1. **Never run with `DEMO_PAYMENTS=true` or demo accounts in production.** Remove the demo
   accounts and the demo-password hint on the login page.
2. **Real payments through a provider** (UPI/card checkout), with the server confirming payment
   by the provider's signed webhook, never by trusting the phone. Required before any money moves.
3. **Rate limits per user** (gap A) plus a separate, stricter limit on the pickup PIN and
   handover QR endpoints, so a 4-digit PIN cannot be guessed (10,000 combinations).
   Lock a handover after about 5 wrong PINs.
4. **HTTPS everywhere**, HSTS, and the panel served from the same domain as the API.
   Set `CORS_ORIGINS` to exactly the panel domain.
5. **Secrets**: keep `.env.supabase.local` out of git (it is), use the host's secret store in
   production, rotate the JWT secret and the database password before launch, and use the
   Supabase *service* key only on the server, never in the phone app.
6. **Staff and admin accounts**: require a strong password and email verification; consider
   two-factor sign-in for admins. Keep at least two admins.
7. **Refresh-token reuse detection**: if a used refresh token appears again, revoke that user's
   whole token family (a stolen token was replayed).
8. **Phone app**: store tokens in the secure store (Keychain/Keystore), not plain storage;
   ship only the public API URL in the app.
9. **Database**: turn on Supabase daily backups and point-in-time recovery; restrict database
   network access to the API host; use a least-privilege database role for the app.
10. **Dependencies and logs**: run `npm audit` in CI; send logs to one place; never log tokens,
    passwords or PINs; alert on 5xx rate and login-failure spikes.
11. **Privacy**: users' names, emails and phone numbers are personal data. Publish a short
    privacy note, limit who can see the People list (admin only, already true), and delete
    or anonymise accounts on request.

## 6. Capacity and cost plan

| Stage | Setup | Handles |
|---|---|---|
| Launch | 1 API instance (1 vCPU, 1 GB), Supabase Pro, object storage | ~2,500 users, ~100 req/s peak |
| Growth | 2 to 3 instances, Redis, load balancer | ~10,000 users |
| Safety net | Uptime check on `/ready`, restart on failure, daily backup | |

The API is stateless apart from sockets, so scaling is "add instances" once gap C is closed.

## 7. Rollout order

1. Fix A, B, E, F and the PIN lockout (small code changes, about a day).
2. Set `STORAGE_DRIVER=s3`; add real production env (`NODE_ENV=production`, secrets, CORS).
3. Real payment provider and webhook; remove demo payments and demo accounts.
4. Load test again against the real Supabase and a staging deployment with about 300 simulated
   users sending realistic traffic (browse, order, status checks) for 10 minutes.
5. Soft launch with one hostel or one shift, watch errors and p95 latency, then open to everyone.
