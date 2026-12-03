# Drive Precise customer app — product specification

| | |
|---|---|
| **Product** | Drive Precise (iOS + Android), customer-facing |
| **Owner** | Drive Precise Ltd |
| **Version** | 1.0 (this repository) |
| **System of record** | Drive Precise Control Centre (`ForgeLinkHQ/budget-accounting-forgelink`) — `/api/customer` |
| **Status** | Built; awaiting the Control Centre's production settings and store accounts. See [LAUNCH.md](LAUNCH.md). |
| **Last updated** | 3 December 2026 |

---

## 1. Purpose

Give every Drive Precise customer one place to look after all of their household's cars, and make booking Drive Precise the obvious next step whenever something is due.

**Business outcomes**

1. More repeat bookings: every due date becomes "Book with Drive Precise", into the real diary.
2. Faster approvals: quoted work is approved line by line in the app instead of by phone.
3. More referrals: the Car Club rewards customers for bringing friends.
4. Less admin: the app, the website and the console all work on one record, the Control Centre's. Nothing is copied between systems.

**Customer promise:** *Stay ahead of car care.* Never miss an MOT, tax, insurance renewal or service, and sort it in under two minutes.

## 2. Principles

| Principle | What it means in the app |
|---|---|
| **One record** | The app shows the Control Centre's snapshot and changes it through actions. It never holds its own copy of the truth, only a cache for opening instantly and working offline. |
| **At a glance** | Home answers "is anything due?" in one look. |
| **Under two minutes** | One question per screen, big chips that move on automatically, sensible defaults, and everything skippable that can be. |
| **Accessible to anyone** | WCAG 2.2 AA as a floor, plus the extras in §9. |
| **Honest data** | Every date shows where it came from ("DVSA MOT record or the date you gave", "10,000 miles at about 6,000 a year"). Nothing about a car is guessed: if the DVLA can't be reached, the customer types it. |
| **Never nag about what's handled** | Work already booked in drops out of "next up" and out of reminders. |
| **Customer in control** | No work without approval; reminders are adjustable; account deletion is one screen away. |

## 3. Users

| Persona | Need | Key features |
|---|---|---|
| **Busy driver** (one car) | Not get fined, not think about it | Reminders, Next up card, book the same again |
| **Household organiser** (2–4 cars) | Keep track of everyone's cars | Household cars with a name and "who drives it", one account |
| **Low-vision / older driver** | Read and tap easily | Text size, high contrast, big targets, screen reader |
| **Pre-purchase buyer** | Know what they're buying | Inspection report with photos and a score (also shareable by link on the website) |
| **Drive Precise (the owner)** | Confirmed work without chasing | Requests, sheets, quotes and the Car Club in the Control Centre console |

## 4. Scope

### In v1.0

Sign-in (Apple, Google, passkey, email code) · cars with DVLA/DVSA lookup · household cars · what's-due list from the Control Centre's care engine · own reminders · booking into the live diary · booking status, cancel, book again · quotes approved line by line with biometric confirmation · service sheets, inspection and health-check reports with photos · Car Club (points, tiers, offers, redemption codes, referral links) · notification and email preferences · offline cache and queue · push notifications and links from emails · accessibility settings · app lock · account deletion.

### Not in v1.0 (see roadmap)

In-app payment · chat · document storage (V5C, policy PDFs) · widgets, Wallet and Siri · multi-language.

## 5. Information architecture

```
Sign in ──► Tabs
            ├─ Home ─────── Next up · Quote ready · Next visit · Your cars · Add a car
            │    └─ Car ─── What's due · Dates · Own reminders · Service plan · Mileage · Found on our visits · MOT history · Reports · Visits · Refresh · Remove
            ├─ Bookings ─── Book a visit · Book the same again · Quotes · Upcoming / History
            │    └─ Booking ─ Status timeline · Details · Report and quote from the visit · Cancel · Book the same again
            ├─ Club ─────── Join (with a friend's code) · Points and tier · Ready to use · Offers · Refer a friend · Points history
            └─ Me ───────── Details · Notifications and email · Reminder times · Security · Accessibility · Contact · About · Sign out · Delete
Full-screen: Add a car · Book · Quote · Report · Set a date / add a reminder · Refer
```

## 6. Features and acceptance criteria

### 6.1 Sign-in

| # | Requirement |
|---|---|
| S1 | Options: Sign in with Apple (iOS, official button), Continue with Google, Sign in with a passkey (when supported), Continue with email (six-digit code). |
| S2 | The account is the Control Centre's Supabase Auth account: the same one the website's `/account` uses. The first sign-in links to the customer record that holds that email. |
| S3 | Cancelling a system sheet returns silently; real errors show in plain English in a banner announced to screen readers. |
| S4 | A build made without the Control Centre's addresses says "This build can't sign in" and offers nothing else. There is no demo mode. |
| S5 | A passkey can be added from Me once signed in. |
| S6 | Store reviewers: typing `EXPO_PUBLIC_REVIEW_EMAIL` shows a password field instead of sending a code. |
| S7 | Business details on the sign-in screen come from `/api/customer/public`. |

### 6.2 Home — target: understood in 3 seconds

| # | Requirement |
|---|---|
| H1 | Greeting with first name and today's date. |
| H2 | A quote waiting for a decision appears first ("Quote ready — £345.50") and opens it. |
| H3 | "Next up" shows the single most urgent due item across all cars that isn't already booked in: headline, plate and car, the due date with its status, the basis in small type, and the right action. |
| H4 | Upcoming bookings with day, start time, car and status. |
| H5 | One card per car with MOT / Tax / Insurance / Service pills (icon + text + colour); booked items read "Service booked 11 Dec". An outstanding manufacturer recall is called out on the card. |
| H6 | Home tab badge = quotes waiting for a decision + overdue items not booked in. |

### 6.3 Add a car — target: under 60 seconds

| Step | Content | Rules |
|---|---|---|
| 1 | Registration on a yellow plate input | Uppercases and strips spaces; 2–7 characters with at least one digit; duplicate check; `vehicle.lookup` (30 per customer per hour, server-enforced). |
| 2 | "Is this your car?" | Make, model, colour, year, fuel, MOT and tax from the DVLA and DVSA. If the registers can't be reached or don't know the plate, the customer types the make and model. |
| 3 | Who drives it? | Optional name, for household cars. |
| 4 | Last service | Rough answer (last 6 months / 6–12 months / over a year) is estimated into a date and says so; or an exact date; skippable. |
| 5 | Insurance renewal | Date and insurer; skippable. |

On finish: `vehicle.add`, then `vehicle.update` with the answers, then the car's page opens.

### 6.4 Car page

| # | Requirement |
|---|---|
| V1 | Plate, name, colour · year · fuel · driver; edit nickname and "who drives it". |
| V2 | Recall banner when the DVLA reports an outstanding recall. Any quote waiting for this car is linked. |
| V3 | "What's due", most urgent first. Each row shows its date, basis and status, and the next action: **Book** (MOT → pre-MOT check, service → minor/major service), **Update** (tax, insurance), **Add date**, or **Done it** (own reminders: repeating ones roll forward, one-offs clear). Booked items show "Booked Fri 11 Dec" and no action. |
| V4 | Dates: MOT, tax (or SORN), insurance and insurer, last service and mileage, each editable. Own reminders listed with remove. |
| V5 | Service plan: every 6/12/24 months or 6k/10k/12.5k/18k miles, whichever comes first. |
| V6 | Mileage: today's estimate with its basis, and "Update mileage". |
| V7 | "Found on our visits": open findings the owner made visible, with "Get these done" → booking pre-filled. |
| V8 | MOT history: recent tests (result, date, mileage, failures, advisories) with the OGL attribution; last-MOT advisories offer "Get these checked". |
| V9 | Reports for this car; visits with Drive Precise. |
| V10 | Refresh from DVLA and DVSA; remove car (history kept). Sticky "Book with Drive Precise". |

### 6.5 Book — target: under 45 seconds

| Step | Content | Rules |
|---|---|---|
| 1 | Which car? | Skipped when launched from a car or there's only one car. |
| 2 | What needs doing? | The Control Centre's active price list: fixed prices, "From" prices, and "Priced for your car". An unconfirmed price says "(indicative)". A service that books itself says so. Diagnostics are never offered. |
| 3 | Anything we should know? | Optional notes (pre-filled from advisories or findings). |
| 4 | Where will the car be? | Address and postcode, pre-filled from the account; the server checks coverage by postcode. |
| 5 | When suits you? | Only days and start times that are actually free (Control Centre availability: lead time, horizon, capacity, blocked dates). |

Result: `booking.request` with a request key. A single confirmed fixed-price service the owner marked "books itself" is confirmed straight away ("You're booked in"); anything else is a request ("Request sent") the owner confirms. A taken slot returns a clear error and the diary reloads.

### 6.6 Bookings tab and booking page

Book a visit; "Book the same again" for the last completed visit; quotes waiting; Upcoming / History. Booking page: status timeline (Requested → Confirmed → On the way → Being worked on → Done), "on the way" with an ETA when the owner sets one, address and notes, the report and quote from the visit, cancel (requested, awaiting a date or confirmed), call or WhatsApp.

### 6.7 Quotes — target: under 30 seconds

| # | Requirement |
|---|---|
| Q1 | Owner's message, then one card per line: description, detail, urgency (Needs doing soon / Advised / Optional), price. Link to the report it came from. |
| Q2 | Every line starts as "Yes, do it"; the customer switches the ones they want to leave to "Not now". |
| Q3 | Optional day and start time from live availability. |
| Q4 | The footer shows the approved total live. Sending asks for Face ID / fingerprint / passcode ("Approve £303.00 of work") unless nothing is approved. |
| Q5 | `quote.decide` records the decisions once. Approved lines become a follow-on job in the console; declined lines stay on record. Opening a quote marks it seen (`quote.view`). |

### 6.8 Reports

Service sheets (tick scale), inspections and health checks (condition scale): what was checked, section by section, with readings, notes and photos; what was found (urgent / worth watching); counts; a score where the owner shows one; the mechanic's name and the disclaimer; "See the quote" when the findings led to one.

### 6.9 Notifications and reminders

| # | Requirement |
|---|---|
| N1 | The Control Centre sends everything: booking received / confirmed / moved / on the way / done / cancelled, quote ready, report ready, due-date reminders, referral rewards and offers. |
| N2 | Reminder lead times: choose one to four of 2 months, 1 month, 14 days, 7 days, 1 day, on the day (default 1 month, 7 days, 1 day). The same setting applies to the website and email. |
| N3 | Push on/off for this phone (asks for permission); email on/off; offers and news opt-in. |
| N4 | The app registers its Expo token on sign-in and unregisters on sign-out. |
| N5 | A tap opens the matching screen; an emailed `/account/...` link opens the app when it's installed. |

### 6.10 Car Club

| # | Requirement |
|---|---|
| C1 | Not a member: benefits from the Control Centre's rules and "Join — it's free", with an optional friend's code (valid before the first completed visit). |
| C2 | Member: tier (Member / Silver / Gold, by lifetime points so spending never drops it), points to spend, progress to the next tier. |
| C3 | Offers show cost, minimum tier and end date; "Use this offer" only when allowed, otherwise the reason. Using one asks to confirm and shows a code to quote when booking. |
| C4 | Referral code with Share and "Invite by name"; the message carries a link to `/account/club?ref=CODE` on the website. Joined and rewarded counts. |
| C5 | Points are awarded by the Control Centre, never the app: per completed visit, to the referrer and the friend when the friend's first visit completes. |
| C6 | Points history. |

### 6.11 Me

Details (name, mobile, address, postcode) · notifications and email · reminder times · sign-in and security (app lock with the phone's biometric, add a passkey) · accessibility and display (§9) · call / WhatsApp / email / website · privacy policy and terms (the website's) · version and company details · sign out · delete my account (explains what is removed and what Drive Precise keeps, confirms, then biometric).

## 7. Offline rules

| Change | Offline |
|---|---|
| Car dates and details, mileage, service plan | Queued; shown at once; later edits to the same car merge so an older value is never sent last |
| Reminder done / removed | Queued |
| Preferences | Queued (merged) |
| Quote seen, push token | Queued once |
| Booking, cancel, quote decision, redemption, joining the club, adding a car, account deletion | Needs a connection: says so |

The queue is per account, sent in order when the app returns to the foreground or reconnects; a change the server refuses is dropped, not retried forever. Due dates and the care engine run on the Control Centre (`src/lib/customer/care.ts` there); the app shows what it sends.

## 8. Data

The app stores, per signed-in account: the last snapshot, the offline queue and its own display settings. Session tokens are in the Keychain or Keystore. Everything else is the Control Centre's. See its `docs/customer-platform.md` for the tables and the API contract.

## 9. Accessibility specification

| Area | Requirement |
|---|---|
| Text scaling | Respects system font size; in-app ×1.0 / ×1.15 / ×1.3 on top; no truncation of important text. |
| Contrast | ≥ 4.5:1 for text, ≥ 3:1 for UI boundaries in light and dark; high-contrast theme. |
| Colour independence | Status = icon + word + colour. |
| Targets | ≥ 48 × 48 pt; primary buttons 56 pt tall. |
| Screen readers | Roles, labels, states and hints; plates spelled out; step announcements; toasts announced; live total on quotes. |
| Motion | Respects Reduce Motion (and an in-app override). |
| Input | No timed interactions; no drag-only gestures; big-button date picker; numbers typed or stepped. |
| Language | Plain English, sentence case. |

## 10. Non-functional requirements

| Area | Target |
|---|---|
| Platforms | iOS and Android supported by Expo SDK 58; passkeys need iOS 16+ / Android 9+. |
| Performance | Cold start to Home < 2 s from the cached snapshot. |
| Privacy | No ads, no tracking SDKs. UK GDPR: in-app deletion; privacy policy linked. |
| Security | No secrets in the app; server-side validation of every action; tokens in Keychain/Keystore; biometric confirmation for approvals; request keys on bookings. |
| Compatibility | `CUSTOMER_API_VERSION` must match; an older app asks to be updated rather than misreading a newer snapshot. |
| Reliability | DVLA/DVSA failures degrade to typed details; network failures show the saved snapshot with a banner. |

## 11. Success metrics (from the Control Centre, no tracking SDK)

- Customers with ≥ 1 car and notifications on
- Bookings per customer per year; share started from a due item or "Book the same again"
- Median time from quote sent → decided; approval rate by urgency
- Club join rate; referrals → completed first visits

## 12. Roadmap

| Release | Items |
|---|---|
| 1.1 | Pay invoices in-app; add a booking to the calendar; monthly email of what's due |
| 1.2 | Home-screen widget; Wallet club card; App Intents ("When's my MOT?") |
| 2.0 | Inspection and brokerage service (valuations, sell / scrap / source the next car) on the same records |
