# School Desk (Next.js PWA)

Light-themed **school class management** UI: attendance, weekly schedule, seating, roster (with gender and student roles), class grade/section, and homeroom teacher. Data is stored in the browser (`localStorage`) **per signed-in user** on this device.

## Authentication and roles

Sign in is required for all app routes except `/login`. [NextAuth.js](https://next-auth.js.org/) (credentials) issues a JWT session with one of:

| Role | Typical use |
|------|-------------|
| **admin** | Full access |
| **teacher** | Same as admin for class data in this app |
| **class_mentor** | View roster, schedule, seating; **view-only** attendance; cannot edit roster, class details, schedule, or seating |

### Demo accounts (development)

If `AUTH_USERS_JSON` is not set, these work locally:

- **admin@school.local** / `admin123`
- **teacher@school.local** / `teacher123`
- **mentor@school.local** / `mentor123`

### Environment variables

Copy `.env.example` to `.env.local` and set:

- **`NEXTAUTH_SECRET`** — required in production (e.g. `openssl rand -base64 32`).
- **`NEXTAUTH_URL`** — your site origin (e.g. `https://your-app.vercel.app` on Vercel).
- **`AUTH_USERS_JSON`** (optional) — replace demo users with real credentials, for example:

```json
{"admin@school.edu":{"password":"your-secure-password","role":"admin"},"teacher@school.edu":{"password":"...","role":"teacher"}}
```

Roles must be exactly: `admin`, `teacher`, or `class_mentor`.

## Scripts

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you will be redirected to `/login` until you sign in.

For the PWA service worker (production-like):

```bash
npm run build
npm start
```

## Deploy on Vercel

1. Import this repository in the [Vercel dashboard](https://vercel.com/new).
2. Add environment variables: **`NEXTAUTH_SECRET`**, **`NEXTAUTH_URL`** (your production URL), and optionally **`AUTH_USERS_JSON`**.
3. Use **Node.js 20.x** or newer (see `engines` in `package.json`).

`vercel.json` sets cache headers for `/sw.js` so updates propagate after deploys.

## Icons

```bash
python3 scripts/gen_icons.py
```

## Project layout

- `app/page.tsx` — home (protected)
- `app/login/` — sign-in
- `app/api/auth/[...nextauth]/route.ts` — NextAuth API
- `middleware.ts` — protects routes
- `components/ClassroomApp.tsx` — main UI
- `lib/auth-options.ts` — NextAuth configuration
- `lib/classroom-storage.ts` — `localStorage` per user id
- `app/manifest.ts` — PWA manifest
- `next.config.mjs` — `@ducanh2912/next-pwa`
