# IOU — debt tracker

Keep track of the money people owe you. Log a loan ("Ahmad — JOD 50 — dinner"),
record partial payments, clear loans when they're paid back, and send a friendly
reminder over WhatsApp. Built with Expo (React Native) + Supabase, and runs on
iOS, Android and the web — where it installs as an offline-capable app (PWA).

## Features

- Debts grouped by person, with a running total ("TOTAL OWED").
- Tap a person to add another loan for them; tap their total to see each loan.
- **PAY PART** records a partial payment; the empty circle clears a loan.
- **Receive payment** takes one lump sum and spreads it over a person's loans:
  a loan of exactly that amount if there is one, otherwise oldest first. Tap
  loans to choose which are paid first. You see the split before confirming.
- **Send reminder** opens the share sheet with a ready-made message.
- History of payments and cleared loans, with how much each person paid back.
- Amounts in JOD with up to 3 decimals (fils); Arabic digits (٥٠) are accepted.
- **Works offline.** The app opens without internet and shows your saved data.
  New debts, payments and cleared loans are saved on the device and uploaded
  automatically when you're back online (a banner shows what's waiting).
  Logging in/out, signing up and editing your profile need a connection.

## Project layout

| Path | What it is |
| --- | --- |
| `app/` | Screens (file-based routing with Expo Router) |
| `lib/auth.tsx` | Who is logged in; keeps you logged in while offline |
| `lib/data.tsx` | All app data: saved on the device, synced with Supabase |
| `lib/pending-changes.ts` | The offline queue of changes waiting to upload |
| `lib/payments.ts` | Decides how a lump-sum payment is split over loans |
| `lib/money.ts`, `lib/dates.ts`, `lib/names.ts` | Formatting / parsing helpers |
| `lib/dialogs.ts` | Alerts & confirmations that also work in a browser |
| `public/` | Web-only files: page template, app manifest, icons, Cloudflare headers |
| `scripts/build-web.mjs` | Builds the web app + service worker into `dist/` |
| `scripts/service-worker.js` | The service worker (makes the web app work offline) |
| `wrangler.jsonc` | Cloudflare hosting settings |

## Run it locally

1. `npm install`
2. Create a `.env` file (never commit it) with your Supabase project's values
   (Supabase dashboard → Project Settings → API):
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
   ```
3. `npx expo start` — then scan the QR code with Expo Go, or press `w` for the web.

To try the real production web build (with offline support) on your computer:
`npm run preview:web` and open http://localhost:8787.

## Host the web app on Cloudflare

The web version is just static files (no server), hosted on
[Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/).
Pick **one** of the two options.

### Option A — automatic deploys from GitHub (recommended)

Every push to `main` builds and publishes the app.

1. Push this repository to GitHub.
2. In the [Cloudflare dashboard](https://dash.cloudflare.com) go to
   **Workers & Pages → Create application**, choose to import a repository from
   **GitHub**, and pick this repo.
3. Use these settings:
   - **Project name:** `iou` (must match `"name"` in `wrangler.jsonc`)
   - **Build command:** `npm run build:web`
   - **Deploy command:** `npx wrangler deploy` (the default)
   - **Build variables** (under advanced settings), the same values as your `.env`:
     - `EXPO_PUBLIC_SUPABASE_URL`
     - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
4. **Deploy.** Your app will be at `https://iou.<your-account>.workers.dev`.

> The Supabase values must be **build** variables, not runtime ones: they're
> baked into the app when it's built. If they're missing, the build stops with
> a clear message instead of publishing a broken app.

### Option B — deploy from your computer

```bash
npx wrangler login   # once: opens the browser to connect your Cloudflare account
npm run deploy       # builds with your local .env and uploads
```

### After the first deploy

- **Supabase → Authentication → URL Configuration → Site URL:** set it to your
  new `https://iou.….workers.dev` address, so sign-up confirmation emails don't
  link to `localhost`.
- **Custom domain (optional):** in the Worker's **Settings → Domains & Routes**.

## Install it on your phone

Open the site once **with internet**, then:

- **iPhone (Safari):** Share button → **Add to Home Screen**. Open IOU from the
  home screen and log in there (iOS keeps home-screen apps separate from Safari).
- **Android (Chrome):** ⋮ menu → **Install app** (or **Add to Home screen**).

From then on it opens without internet. When you deploy a new version, the app
shows **"New version available — tap to update"**.

## Useful commands

| Command | Does |
| --- | --- |
| `npx expo start` | Development server (phone via Expo Go, or web) |
| `npm run lint` | Check the code for problems |
| `npm run build:web` | Production web build into `dist/` |
| `npm run preview:web` | Build + serve it locally exactly like Cloudflare does |
| `npm run deploy` | Build + publish to Cloudflare |
