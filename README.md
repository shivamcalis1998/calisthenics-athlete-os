# CALISTHENICS ATHLETE OS

**Build strength. Master control. Become an athlete.**

A premium, full-stack calisthenics training command centre — **Next.js + Supabase**,
with Google login, per-user cloud-synced data, a first-time onboarding wizard, and
12 training/planning modules. Dark "Vitalize" design system (lime `#c9e500` on
green-tinted black, vitality-green nutrition rings).

---

## Quick start

```bash
npm install
npm run dev      # http://localhost:3000
```

Build / run production:

```bash
npm run build
npm start
npm run typecheck   # tsc --noEmit
```

Requires **Node 18+** (built on Node 22).

> Without Supabase env vars the app still runs in a **local profile** mode (data in
> the browser). Google login + cloud sync turn on as soon as you add the two env
> vars below.

---

## Enabling Google login + cloud storage (Supabase)

You said you'd provide credentials — here's exactly where they go.

### 1. Create the Supabase project
1. Go to <https://supabase.com> → **New project**.
2. Open **Project Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 2. Add env vars
```bash
cp .env.local.example .env.local
# paste your URL + anon key into .env.local
```
(`.env.local` is gitignored — never commit it.)

### 3. Create the database tables
In the Supabase dashboard → **SQL Editor → New query**, paste the contents of
[`supabase/schema.sql`](supabase/schema.sql) and **Run**. This creates:
- `profiles` — one row per user (identity + onboarding flag)
- `athlete_state` — the full training state (JSONB), one row per user
- Row-Level Security so each user can only read/write their own rows
- A trigger that auto-creates a profile on signup

### 4. Turn on Google auth
1. Supabase → **Authentication → Providers → Google** → enable.
2. In **Google Cloud Console** → *APIs & Services → Credentials* → create an
   **OAuth client ID** (type: Web application).
3. Add the **Authorized redirect URI** that Supabase shows you
   (`https://YOUR-PROJECT.supabase.co/auth/v1/callback`).
4. Paste the Google **Client ID + secret** back into Supabase's Google provider.
5. In Supabase → **Authentication → URL Configuration**, add your site URLs to
   **Redirect URLs**: `http://localhost:3000/**` for dev (and your production URL).

Restart `npm run dev` — the **Continue with Google** button is now live.

---

## How data flows

To enable cloud-synced Form Coach review history, run [`supabase/schema/27_form_reviews.sql`](supabase/schema/27_form_reviews.sql) in Supabase SQL Editor. Uploaded review clips are analyzed in the browser and are not stored. Live workout coaching sends periodic camera frames to Gemini while its camera switch is on; those frames are not stored by this app.

Live AI coaching in the workout trainer uses a Gemini API key. Create a key in [Google AI Studio](https://aistudio.google.com/app/apikey), add it as `GEMINI_API_KEY` in `.env.local`, and restart the dev server. The free tier has usage limits and Google may use submitted frames to improve its products. The trainer sends one camera frame about every eight seconds while the coach is on.

- **Auth:** Supabase Auth (Google OAuth) with cookie sessions (`@supabase/ssr`).
  `middleware.ts` refreshes the session and protects routes server-side.
- **Per-user data:** the whole training state is stored as one JSONB row in
  `athlete_state` under the user's id, guarded by Row-Level Security.
- **Sync:** on login the app loads your cloud state into the in-memory store; every
  change is debounced and written back to Supabase. A per-user `localStorage` cache
  gives instant load + offline resilience.
- **First login:** an onboarding wizard collects name, age, height, weight, body
  measurements and current capabilities (pull-ups, dips, push-ups, L-sit, handstand,
  running, skipping). These seed your profile, baselines and Progress metrics, so
  every chart starts from real data.

---

## Tech stack

| Concern         | Choice                                              |
| --------------- | --------------------------------------------------- |
| Framework       | Next.js 14 (App Router) + React 18 + TypeScript     |
| Auth + DB       | Supabase (Postgres + Auth, Google provider)         |
| State + sync    | Zustand (in-memory) ↔ Supabase JSONB + localStorage |
| Styling         | Tailwind CSS (custom dark design system)            |
| Charts / icons  | Recharts · lucide-react (tree-shaken registry)      |

---

## Modules

Dashboard · Today's Workout (interactive trainer with working rest timer + PR
detection) · Form Coach (live camera feedback during a workout) · Training Plan (editable 12-week split) · Skills Lab (7 skills,
progressions) · Progress Tracker (27 metrics, charts) · Nutrition (macros, meals,
Indian food DB) · Cardio (running + skipping) · Recovery (readiness + overtraining
caution) · 12-Week Programme · Long-Term Roadmap · Academy Planner · Settings
(profile, backup/restore, CSV export, sign out).

---

## Project structure

```
app/                 Next.js routes
  (main)/            authenticated shell + all module pages
  login, onboarding, session, auth/callback
src/
  components/        UI system, charts, layout, router shim, Providers
  pages/             one component per screen (rendered by app/ routes)
  store/             Zustand store, auth, types
  lib/               supabase clients, sync, selectors, timers, utils
  data/              seed data (programme, skills, foods, metrics)
supabase/schema.sql  database + RLS + triggers
```

---

## Limitations (honest)

- Cloud sync uses a last-write-wins JSONB document (simple + robust for one user
  across devices); it is not multi-device real-time merge.
- Cardio is manual entry — no GPS/wearable integration is claimed.
- The recovery module is self-monitoring, **not** medical advice.
- Academy financials are your own estimates, not guarantees.
