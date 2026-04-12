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

## Deploy on Vercel

1. Import this repository in the [Vercel dashboard](https://vercel.com/new) (or use the Vercel CLI).
2. Use the defaults: **Framework Preset** = Next.js, **Build Command** = `next build`, **Install Command** = `npm install`, **Output** = handled by Next.js.
3. Set **Node.js** to **20.x** or newer in Project Settings → General (the app declares `engines.node` accordingly).

Production builds run with `NODE_ENV=production`, so `@ducanh2912/next-pwa` emits `public/sw.js` during `next build` and the installable PWA works on your deployment URL.

`vercel.json` sets short cache headers for `/sw.js` so updates roll out reliably after each deploy.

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
