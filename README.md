# Drive Precise — customer app

**Stay ahead of car care.** The Drive Precise app for iPhone and Android: customers see every car in the household at a glance, get reminded before MOT, tax, insurance and services are due, book or rebook a mobile visit in under a minute, approve extra repairs with Face ID, and earn rewards in the Drive Precise Car Club.

One codebase (Expo SDK 58 / React Native 0.88 / TypeScript) builds for the **App Store** and **Google Play**. The backend is **Supabase** (Postgres + Auth + Edge Functions), with real vehicle data from the **DVLA** and **DVSA**.

| Home | Garage | Car | Repairs | Booking |
|---|---|---|---|---|
| ![Home](docs/screenshots/02-home.png) | ![Garage](docs/screenshots/03-garage.png) | ![Vehicle](docs/screenshots/04-vehicle.png) | ![Repairs](docs/screenshots/05-repairs.png) | ![Booking](docs/screenshots/07-book-when.png) |

| Add a car | DVLA match | Car Club | Me & accessibility | High contrast |
|---|---|---|---|---|
| ![Plate](docs/screenshots/08-add-car-plate.png) | ![Confirm](docs/screenshots/09-add-car-confirm.png) | ![Club](docs/screenshots/10-club.png) | ![Me](docs/screenshots/11-me-accessibility.png) | ![High contrast](docs/screenshots/12-high-contrast.png) |

> Screenshots are from the built-in demo mode — every vehicle and person in them is made up.

---

## Contents

1. [What it does](#what-it-does)
2. [Run it now (demo mode)](#run-it-now-demo-mode)
3. [Connect the real backend](#connect-the-real-backend)
4. [How it works](#how-it-works)
5. [Project structure](#project-structure)
6. [The care engine](#the-care-engine)
7. [Security and privacy](#security-and-privacy)
8. [Accessibility](#accessibility)
9. [Running the business side](#running-the-business-side)
10. [Testing and CI](#testing-and-ci)
11. [Shipping to the stores](#shipping-to-the-stores)
12. [Roadmap](#roadmap)

Deeper documents: **[Product spec](docs/SPEC.md)** · **[Market & API research](docs/RESEARCH.md)** · **[Launch checklist](docs/LAUNCH.md)** · **[Store listing copy](docs/STORE_LISTING.md)**

---

## What it does

| Area | What the customer gets |
|---|---|
| **At a glance** | Home shows the one thing that matters next ("MOT due in 12 days"), any repairs waiting for approval, the next visit, and a traffic-light row for every car. Icons + words + colour, never colour alone. |
| **Cars & family cars** | Type the registration → make, colour, fuel, MOT expiry, tax date and full MOT history are fetched from the DVLA and DVSA. Add family cars ("Driven by Jess") and share the whole garage with a partner. |
| **Reminders** | MOT, tax, insurance, service and custom reminders (tyres, cambelt, breakdown cover…). Choose 2 months / 1 month / 14 / 7 / 1 day before and the time of day. Scheduled on the phone so they work offline. |
| **Smart service timing** | Works out average miles a year from MOT odometer readings and predicts when the service is due by **miles or months, whichever comes first**. |
| **Book & rebook** | Six one-tap steps: car → job → day + morning/afternoon → where (home/work/other — it's a mobile service) → notes → send. "Rebook last visit" pre-fills everything. |
| **Approve repairs** | Extra work arrives as a list with urgency ("Safety — fix now", "Needs doing soon", "Can wait"), price per item and a live total. Approve with Face ID / fingerprint. |
| **Booking history** | Upcoming and past visits, status timeline, work done and price, total spent. |
| **Car Club** | Free to join; Steel → Silver → Gold tiers, points per visit and per referral, offers to claim, referral code to share. |
| **Sign-in** | Sign in with Apple, Google, a **passkey** (Face ID / fingerprint, no password) or a 6-digit email code. Optional Face ID app lock. |
| **Accessibility** | Text size on top of the phone's own, high-contrast theme, reduce motion, screen-reader labels throughout, 48-pt touch targets. See [Accessibility](#accessibility). |
| **Account** | Edit details, delete account in-app (store requirement), sign out. |

Every flow is built to take **under two minutes**, one question per screen, with big "slide to next" cards rather than long forms.

## Run it now (demo mode)

Without any backend configured the app runs on realistic demo data, so you can try every screen straight away.

```bash
git clone https://github.com/ForgeLinkHQ/drive-precise-app.git
cd drive-precise-app
npm install
npx expo start          # press i (iOS simulator), a (Android) or w (web), or scan the QR code
```

- **Expo Go** works for most screens. Sign in with Apple, passkeys and push notifications need a **development build**: `npx eas-cli@latest build --profile development`.
- Tap **Explore the demo** on the sign-in screen. The demo car's MOT is always 12 days away, a quote is waiting, and the second car's service is booked in.
- `npm run export:web` builds the web version (used for the clickable preview).

## Connect the real backend

The full step-by-step is in **[docs/LAUNCH.md](docs/LAUNCH.md)**. In short:

```bash
# 1. Supabase project
npx supabase link --project-ref <your-ref>
npx supabase db push                                  # creates tables, security rules and functions
npx supabase secrets set DVLA_VES_API_KEY=... DVSA_CLIENT_ID=... DVSA_CLIENT_SECRET=... \
  DVSA_TOKEN_URL=... DVSA_API_KEY=... NOTIFY_WEBHOOK_SECRET=...
npx supabase functions deploy vehicle-lookup notify-customer delete-account

# 2. App config
cp .env.example .env    # fill EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start
```

As soon as `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are set, the demo button disappears and real sign-in, DVLA lookups and syncing switch on.

## How it works

```mermaid
flowchart LR
  subgraph Phone["Customer's phone (Expo app)"]
    UI[Screens] --> Store[Local store<br/>works offline]
    Store --> Engine[Care engine<br/>due dates + reminders]
    Engine --> Notif[Local notifications]
    UI --> Auth[Supabase Auth<br/>Apple · Google · passkey · email code]
  end
  Store <-->|RLS-protected tables + RPCs| DB[(Supabase Postgres)]
  UI -->|registration| Lookup[Edge fn: vehicle-lookup]
  Lookup --> DVLA[DVLA Vehicle Enquiry API]
  Lookup --> DVSA[DVSA MOT History API]
  DB -->|DB webhook| Notify[Edge fn: notify-customer] --> Expo[Expo push] --> Phone
  CC[Drive Precise Control Centre<br/>/ Supabase dashboard] -->|staff role| DB
```

- **Local-first.** The app keeps a copy of the household's data on the phone and writes through to Supabase. If the signal drops, the customer still sees their cars and reminders; a banner says when something hasn't synced yet.
- **Keys stay server-side.** DVLA and DVSA credentials live only in Supabase secrets; the app calls the `vehicle-lookup` edge function, which is signed-in-only and rate-limited per customer.
- **Server rules, not client trust.** Booking status, prices, quote decisions, points and offers can only change through checked database functions (`cancel_booking`, `answer_quote`, `join_club`, `redeem_offer`, …).

## Project structure

```
src/
  app/                      Expo Router screens (file = route)
    _layout.tsx             providers, sign-in guard, app lock, reminder sync, notification taps
    sign-in.tsx             Apple / Google / passkey / email code, or demo
    (tabs)/                 Home · Garage · Bookings · Club · Me
    vehicle/add.tsx         add a car (plate → DVLA match → who drives → miles → service → insurance)
    vehicle/[id].tsx        car detail: what's due, service plan, mileage, MOT history, visits
    booking/new.tsx         book / rebook (car → job → when → where → notes → send)
    booking/[id].tsx        status timeline, details, cancel, book again
    repairs/[id].tsx        approve or decline extra work
    reminder.tsx            set MOT / tax / insurance / last-service dates, custom reminders
    refer.tsx, family.tsx   referrals and household sharing
  components/
    ui.tsx                  design system (text, buttons, chips, toggles, status pills, number plate…)
    SlideFlow.tsx           one-question-per-card flow with progress and slide animation
    inputs.tsx              plate input, big-target date picker
    vehicle.tsx             vehicle card, due row
    feedback.tsx            in-app toasts and confirm sheets
  lib/
    schedule.ts             care engine (pure, unit tested)
    mileage.ts              miles-per-year estimate from MOT odometer readings
    dates.ts                calendar-day maths (no timezone traps)
    store.tsx               data context + offline cache + write-through sync
    remote.ts               Supabase table/RPC mapping
    auth.tsx                sign-in methods
    notifications.ts        local reminder scheduling, push token, tap routing
    settings.tsx, theme.ts  accessibility settings, light/dark/high-contrast palettes
    catalogue.ts            services, club tiers, offers, business details  ← edit these
    demo.ts                 demo data and demo plate lookup
supabase/
  migrations/               schema, RLS, server-side functions, seed offers
  functions/                vehicle-lookup · notify-customer · delete-account (Deno)
  tests/                    SQL scenario test for the security rules
docs/                       spec, research, launch checklist, store copy, screenshots, .well-known templates
app.config.ts               app identity, permissions, passkey domain, plugins
eas.json                    build + submit profiles
```

## The care engine

`src/lib/schedule.ts` turns a car's records into ranked "what's due" items and a reminder plan.

| Item | Where the date comes from |
|---|---|
| **MOT** | DVSA/DVLA MOT expiry. New cars with no MOT yet: 3 years from first registration (Great Britain). |
| **Tax** | DVLA tax due date. SORN cars are shown as off the road with nothing to do. |
| **Insurance** | The renewal date the customer enters (there is no public insurance-date API). |
| **Service** | Last service + interval (6/12/24 months **or** 6k/10k/12.5k/18k miles). The miles route uses the customer's mileage or the slope of their MOT odometer readings to predict the date — whichever comes first wins. |
| **Custom** | Anything the customer adds, once or repeating yearly / two-yearly. |

Ranking: overdue (most late first) → due within 30 days → missing dates → fine. Anything already **booked in with Drive Precise** drops out of "next up" and isn't reminded about. Reminders are capped at 60 so iOS's 64-notification limit is never hit.

## Security and privacy

- **Row Level Security on every table.** A customer can only read their own household. Staff (rows in `staff`) can manage everything.
- **No secrets in the app.** Only the Supabase URL and anon key ship; DVLA/DVSA keys are server-side.
- **Session tokens in the Keychain / Keystore** via `expo-secure-store` (chunked to fit its size limit).
- **Booking inserts are sanitised server-side**: status is forced to `requested`, price and summary are cleared, the date must be in the future, the car must belong to the customer.
- **Quote answers can't change prices**, and can only be given once.
- **Structured logs with fixed event names** in edge functions — customer input is never written into log messages.
- **Account deletion** in-app removes the login, profile, cars, club data and push tokens, keeping only anonymised job rows (registration, job, date, price) for business records.
- Passkeys use Supabase Auth's beta passkey support with the domain you own as the relying party.

## Accessibility

Built to WCAG 2.2 AA and the iOS / Android accessibility guidelines:

- **Text** follows the phone's Dynamic Type / font size, plus an in-app Standard / Large / Largest setting. Layouts wrap rather than truncate.
- **Contrast**: every text colour pair is at least 4.5:1; an optional high-contrast theme uses black, white and yellow with heavy outlines.
- **Never colour alone**: every status has an icon and words ("Overdue", "Due soon", "Needs a date").
- **Touch targets** are at least 48 × 48.
- **Screen readers**: every control has a role, label, state and hint; number plates are read letter by letter; each step of a flow is announced ("Step 3 of 6. When suits you?"); toasts are announced.
- **Motion**: slide animations respect the phone's Reduce Motion setting and an in-app override.
- **One thing at a time**: flows ask one question per screen with large chips that move on automatically.
- Vibration feedback is optional.

## Running the business side

Customers' bookings, quotes and club data land in Supabase. Drive Precise manages them from the **Control Centre** (or the Supabase dashboard) using a staff account:

```sql
-- make yourself staff (once)
insert into staff (user_id, name) select id, 'Owner' from auth.users where email = 'you@yourdomain';

-- confirm a booking (customer gets a push: "Booking confirmed")
update bookings set status = 'confirmed', external_ref = 'TM-1234' where id = '...';

-- send a repair quote for approval
with q as (
  insert into quotes (household_id, vehicle_id, booking_id, note)
  select household_id, vehicle_id, id, 'Found during the service' from bookings where id = '...'
  returning id
)
insert into quote_items (quote_id, title, reason, urgency, price_gbp, sort)
select q.id, x.* from q, (values
  ('Front pads and discs', 'Pads at 2 mm', 'safety', 168, 1),
  ('Nearside front tyre', 'Tread 1.8 mm', 'soon', 82, 2)) as x(title, reason, urgency, price_gbp, sort);

-- finish the job (customer gets 100 club points automatically)
update bookings set status = 'completed', price_gbp = 189, summary = 'Full service and wiper blade' where id = '...';
```

`external_ref` holds the TechMan job number so the app and TechMan can be matched up. Services, offers and club tiers are in `src/lib/catalogue.ts` and the `offers` table — **the perks and offers shipped are examples; set your own.**

## Testing and CI

```bash
npm run typecheck     # TypeScript, strict
npm run lint          # Expo ESLint config
npm test              # care engine: dates, mileage, due dates, ranking, reminder plan (18 tests)
cd supabase/functions && deno test --allow-env     # DVLA/DVSA merge
psql -f supabase/tests/supabase_shim.sql -f supabase/migrations/*.sql -f supabase/tests/rls_scenario.sql
```

GitHub Actions (`.github/workflows/ci.yml`) runs all three on every pull request: app checks, Deno checks and tests, and the migration plus a security scenario against Postgres 16 (households can't see each other, booking fields can't be forged, quotes and points behave).

## Shipping to the stores

```bash
npx eas-cli@latest init                    # links the project, gives you EAS_PROJECT_ID
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios   # → App Store Connect / TestFlight
npx eas-cli@latest submit --platform android
```

Accounts, certificates, the passkey domain files, privacy forms, screenshots and review notes are all covered in **[docs/LAUNCH.md](docs/LAUNCH.md)**; ready-to-paste listing text and privacy answers are in **[docs/STORE_LISTING.md](docs/STORE_LISTING.md)**.

## Roadmap

- **1.1** Live availability (real slots instead of morning/afternoon), photos/video on repair items, pay invoices in-app (Stripe), add-to-calendar.
- **1.2** Home-screen widget ("MOT in 12 days"), Apple Wallet club card, Siri / App Intents ("When's my MOT?").
- **2.0** Brokerage and inspection service (sell / scrap / source the next car) from the same garage data.

---

© Drive Precise Ltd (company no. 15264715). Built on the ForgeLink platform.
