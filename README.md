# Classroom Companion (Next.js PWA)

Installable web app for **attendance**, **weekly schedule**, and **seating**. Data is stored in the browser (`localStorage`).

## Scripts

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The service worker is injected when you run **`npm run build`** then **`npm start`** (or your host’s production build). In development, PWA packaging is disabled so `next dev` stays fast.

```bash
npm run build
npm start
```

## Icons

Regenerate placeholder PNGs:

```bash
python3 scripts/gen_icons.py
```

## Project layout

- `app/page.tsx` — home route
- `components/ClassroomApp.tsx` — client UI and persistence
- `lib/classroom-storage.ts` — load/save state
- `app/manifest.ts` — web app manifest (metadata route)
- `next.config.mjs` — `@ducanh2912/next-pwa` wrapper
