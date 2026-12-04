# Drive Precise — customer app

**Stay ahead of car care.** The Drive Precise app for iPhone and Android. Customers see every car in the household at a glance and are reminded before MOT, tax, insurance and services are due. They book a mobile visit into Drive Precise's real diary, approve quoted work line by line with Face ID, read their service sheets and inspection reports, and earn rewards in the Car Club.

One codebase (Expo SDK 58, React Native 0.88, TypeScript) builds for the **App Store** and **Google Play**. The app has **no backend of its own**. It is one of two windows onto the **Drive Precise Control Centre** ([ForgeLinkHQ/budget-accounting-forgelink](https://github.com/ForgeLinkHQ/budget-accounting-forgelink)); the other is the website's `/account` ([ForgeLinkHQ/drive-precise-website](https://github.com/ForgeLinkHQ/drive-precise-website)). Both windows show one account and one set of records.

| Sign in | Home | Car | Household car | Report |
|---|---|---|---|---|
| ![Sign in](docs/screenshots/01-sign-in.png) | ![Home](docs/screenshots/02-home.png) | ![Car](docs/screenshots/03-car.png) | ![Household car](docs/screenshots/04-household-car.png) | ![Report](docs/screenshots/05-report.png) |

| Quote | Book | Bookings | Car Club | Me |
|---|---|---|---|---|
| ![Quote](docs/screenshots/06-quote.png) | ![Book](docs/screenshots/07-book.png) | ![Bookings](docs/screenshots/08-bookings.png) | ![Club](docs/screenshots/09-club.png) | ![Me](docs/screenshots/10-me.png) |

> The screenshots are this build running against a stand-in for the Control Centre's API. The stand-in's data was produced by the Control Centre's own care engine, availability, Car Club and business-profile modules. The people and cars are made up.

Deeper documents: **[Product spec](docs/SPEC.md)** · **[Market & API research](docs/RESEARCH.md)** · **[Launch checklist](docs/LAUNCH.md)** · **[Store listing copy](docs/STORE_LISTING.md)**

---

## How the three repos fit together

```mermaid
flowchart LR
  subgraph Customer
    App[Drive Precise app<br/>this repo]
    Web[Website /account and /book<br/>drive-precise-website]
  end
  subgraph CC[Control Centre — budget-accounting-forgelink]
    API["/api/customer<br/>/api/customer/public"]
    Console[Your console<br/>bookings · sheets · quotes · club]
    DB[(Control Centre Supabase<br/>Auth + Postgres)]
    Out[Outbox → Expo push + email]
  end
  App -- "Bearer token" --> API
  Web -- "/api/core/* same-origin" --> API
  App -. "sign-in" .-> DB
  Web -. "sign-in" .-> DB
  API --> DB
  Console --> DB
  DB --> Out --> App
  API --> DVLA[DVLA + DVSA]
```

- **Sign-in** uses the Control Centre's Supabase Auth: a six-digit email code, Apple, Google or a passkey. The first sign-in links to the customer record Drive Precise already holds for that email.
- **Every read** is one call, `GET /api/customer`, which returns the whole account snapshot (`src/lib/contract.ts`, version-checked). **Every change** is one action, `POST /api/customer { action, … }`, which answers with the fresh snapshot. The Control Centre runs each action server-side, scoped to the caller's customer record. The app never reads a table.
- **Notifications** are sent by the Control Centre's outbox: booking updates, "on my way", quotes, reports, reminders and Car Club news. The app only registers its Expo push token. A customer is never reminded twice, whether they use the app, the website or both.

## What it does

| Area | What the customer gets |
|---|---|
| **At a glance** | Home shows the one thing to do next ("MOT due in 17 days"), quotes waiting, the next visit, and a status row for every car. Icons, words and colour together, never colour alone. |
| **Cars, including household cars** | Type the registration: make, colour, fuel, MOT and tax dates and the full MOT history come from the DVLA and DVSA. Name a car and say who drives it. If the registers can't be reached, the customer types the details; nothing is guessed. |
| **What's due** | MOT, tax, insurance, service (by months or miles, whichever comes first, from MOT odometer readings) and the customer's own reminders. Anything already booked in drops out. |
| **Book** | Car, then the work (live prices from the Control Centre's price list), notes, where the car will be, then a day and start time that is actually free. One confirmed fixed-price service books itself; anything else is a request Drive Precise confirms. |
| **Quotes** | Each line has its price and urgency. The customer approves all of it or just some lines, optionally picks a day, and confirms with Face ID or fingerprint. |
| **Reports** | Service sheets, inspections with photos and a condition score, and health checks: what was checked, what was found, and the quote it led to. |
| **Car Club** | Points per visit, a referral code and link, tiers, offers, and redemption codes. |
| **Me** | Details, notification and email preferences, reminder lead times (shared with the website), app lock, passkeys, accessibility, contact, delete account. |
| **Offline** | The last snapshot is kept per account. Dates, reminders and preferences changed with no signal are queued and sent later. Bookings, quote decisions and redemptions need a connection, because they depend on the live diary and balance. |
| **Links** | Notification taps and emailed `https://…/account/...` links open the matching screen (`src/app/+native-intent.tsx`). |

## Run it

```bash
git clone https://github.com/ForgeLinkHQ/drive-precise-app.git
cd drive-precise-app
npm install
cp .env.example .env    # the Control Centre's Supabase URL + publishable key, and its address
npx expo start
```

Without those three values the sign-in screen says "This build can't sign in" and offers nothing else. There is no demo mode: every screen shows a real account. Apple sign-in, passkeys and push need a **development build** (`npx eas-cli@latest build --profile development`), not Expo Go.

## Project structure

```
src/
  app/                       Expo Router screens (file = route)
    _layout.tsx              providers, sign-in guard, app lock, push registration, notification taps
    +native-intent.tsx       emailed /account links → app screens
    sign-in.tsx              Apple / Google / passkey / email code
    (tabs)/                  Home · Bookings · Club · Me
    vehicle/add.tsx          plate → DVLA match (or typed details) → who drives → last service → insurance
    vehicle/[id].tsx         what's due, dates, own reminders, service plan, mileage, findings, MOT history, reports, visits
    booking/new.tsx          car → work → notes → where → day and start time
    booking/[id].tsx         status timeline, details, report and quote from the visit, cancel, book again
    quote/[id].tsx           approve line by line, pick a day
    report/[id].tsx          service sheet, inspection or health check
    reminder.tsx             set MOT / tax / insurance / last-service dates, add own reminders
    refer.tsx                personal invite with the referral link
  components/                design system, slide-flow, inputs, vehicle cards, toasts and confirm sheets
  lib/
    contract.ts              the Control Centre's API types (copy; CUSTOMER_API_VERSION must match)
    core.ts                  API client
    store.tsx                snapshot, offline cache and queue, run(action)
    outbox.ts                what may queue, local preview of queued changes, link routing
    auth.tsx, supabase.ts    sign-in
    notifications.ts         permission, push token, tap listener
    referral.ts, format.ts, registration.ts, dates.ts
    settings.tsx, theme.ts   accessibility settings, light / dark / high-contrast palettes
```

## Security and privacy

- **Nothing secret ships.** The app holds only the Control Centre's Supabase URL, its publishable key and the API address. DVLA, DVSA, Resend and Expo credentials are server-side in the Control Centre.
- **Session tokens** are stored in the iOS Keychain or Android Keystore through `expo-secure-store`, chunked to fit its size limit.
- **The server decides.** Prices, availability, quote totals, points and redemptions are computed and checked by the Control Centre. The app sends intentions, never values.
- **Approving work** asks for Face ID, fingerprint or the phone's passcode. A phone with no lock at all is not blocked.
- **Booking retries** carry a request key, so a dropped connection can't book twice.
- **Account deletion** (Me → Delete my account) removes the sign-in, devices, preferences, Car Club membership and the customer's cars. Records of work done and invoices stay with Drive Precise for its accounts, as the privacy policy says.

## Accessibility

Built to WCAG 2.2 AA and the iOS and Android accessibility guidelines:

- Text follows the phone's font size, plus an in-app Standard / Large / Largest setting.
- Every text colour pair is at least 4.5:1. There is an optional high-contrast theme.
- Every status has an icon and words as well as a colour.
- Touch targets are 48 × 48 or larger.
- Every control has a role, label and state. Number plates are read letter by letter, and each step of a flow is announced.
- Motion follows Reduce Motion and an in-app override. One question per screen.

## Testing and CI

```bash
npm run typecheck      # TypeScript, strict
npm run lint           # Expo ESLint config
npm test               # offline queue, link routing, referral links, registrations, dates
npm run export:web     # proves every route bundles
```

GitHub Actions runs all four on every pull request. The API the app calls is tested in the Control Centre's own CI, including a SQL suite against real Postgres.

## Shipping to the stores

```bash
npx eas-cli@latest init
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Accounts, environment values, the website's app-link files, privacy forms and review notes are covered in **[docs/LAUNCH.md](docs/LAUNCH.md)**. Listing text is in **[docs/STORE_LISTING.md](docs/STORE_LISTING.md)**.

---

© Drive Precise Ltd (company no. 15264715). Independent BMW specialist, not affiliated with BMW. Built on the ForgeLink platform.
