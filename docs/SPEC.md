# Drive Precise customer app — product specification

| | |
|---|---|
| **Product** | Drive Precise (iOS + Android), customer-facing |
| **Owner** | Drive Precise Ltd |
| **Version** | 1.0 (this repository) |
| **Status** | Built; awaiting backend credentials and store accounts — see [LAUNCH.md](LAUNCH.md) |
| **Last updated** | 3 December 2026 |

---

## 1. Purpose

Give every Drive Precise customer one place to look after all of their household's cars, and make booking Drive Precise the obvious, effortless next step whenever something is due.

**Business outcomes**

1. More repeat bookings — every due date becomes a one-tap "Book with Drive Precise".
2. Faster approvals — extra work approved in the app instead of phone tag.
3. More referrals — the Car Club rewards customers for bringing friends.
4. Less admin — bookings, approvals and customer details land in one database the Control Centre can read.

**Customer promise:** *Stay ahead of car care.* Never miss an MOT, tax, insurance renewal or service, and sort it in under two minutes.

## 2. Principles

| Principle | What it means in the app |
|---|---|
| **At a glance** | Home answers "is anything due?" in one look: one "next up" card, a status row per car, nothing else competing. |
| **Under two minutes** | Every task is one question per screen, big chips that move on automatically, sensible defaults, everything skippable that can be. Target times are in §6. |
| **Accessible to anyone** | WCAG 2.2 AA as a floor, plus the extras in §9. Tested with screen reader, largest text, high contrast and reduced motion. |
| **Honest data** | Every date shows where it came from ("DVSA MOT record", "Date you entered", "10,000 miles at about 9,600 a year"). |
| **Never nag about what's handled** | Jobs already booked in with Drive Precise drop out of "next up" and reminders. |
| **Customer in control** | Nothing extra is done without approval; reminders are fully adjustable; account deletion is one screen away. |

## 3. Users

| Persona | Need | Key features |
|---|---|---|
| **Busy driver** (one car) | Not get fined, not think about it | Reminders, Next up card, rebook last visit |
| **Household organiser** (2–4 cars) | Keep track of everyone's cars | Family cars, "Driven by …", shared garage |
| **Low-vision / older driver** | Read and tap easily | Text size, high contrast, big targets, screen reader |
| **Small business with vans** | Keep vehicles road-legal | "Business" driver tag, multiple vehicles, booking history and totals |
| **Drive Precise (staff)** | Get confirmed work without chasing | Booking requests, quote approvals, club data via Control Centre |

## 4. Scope

### In v1.0

Sign-in (Apple, Google, passkey, email code) · demo mode · garage with DVLA/DVSA lookup · family cars and household sharing · due-date engine with mileage-based service prediction · local reminders · booking and rebooking · booking history and status · repair approvals with biometric confirmation · Car Club (tiers, points, offers, referrals) · profile · accessibility settings · app lock · push for booking/quote updates · account deletion.

### Not in v1.0 (see roadmap)

Live slot availability · in-app payment · photos/video on quotes · chat · document storage (V5C, policy PDFs) · widgets/Wallet/Siri · multi-language.

## 5. Information architecture

```
Sign in ──► Tabs
            ├─ Home ─────────── Next up · Repairs waiting · Next visit · Quick actions · Cars · Club strip
            ├─ Garage ───────── My cars · Family cars · Add car · Share garage
            │    └─ Car ─────── What's due · Service plan · Mileage · MOT history · Visits · Remove
            ├─ Bookings ─────── Book · Rebook last · Upcoming / History
            │    └─ Booking ─── Status timeline · Details · Quote link · Cancel · Book again
            ├─ Club ─────────── Join · Tier & points · Offers · Referral code · How points work
            └─ Me ───────────── Details · Reminders · Security · Accessibility · Family · Help · About · Sign out · Delete
Flows (full-screen): Add car · Book · Set a date / custom reminder · Approve repairs · Refer · Family
```

## 6. Features and acceptance criteria

### 6.1 Sign-in

| # | Requirement |
|---|---|
| S1 | Options shown: Sign in with Apple (iOS, official Apple button), Continue with Google, Sign in with a passkey (when the device supports passkeys), Continue with email (6-digit code). |
| S2 | Email: valid address enables "Email me a code"; 6 digits enables "Sign in"; the code field supports one-time-code autofill. |
| S3 | Apple: the name Apple shares on first sign-in is saved to the profile. |
| S4 | Cancelling a system sheet returns silently; real errors show in plain English in a banner announced to screen readers. |
| S5 | Without backend config, "Explore the demo" is shown and the live options are dimmed and explained. |
| S6 | A passkey can be added from Me once signed in; passkey sign-in then works without email or password. |
| S7 | Store reviewers: typing the configured review email (`EXPO_PUBLIC_REVIEW_EMAIL`) shows a password field instead of sending a code. |

### 6.2 Home (at a glance) — target: understood in 3 seconds

| # | Requirement |
|---|---|
| H1 | Greeting with first name and today's date. |
| H2 | If any quote is awaiting approval, a gold card "N repairs need your OK" appears first and opens the approval screen. |
| H3 | "Next up" card shows the single most urgent item across all cars that isn't already booked in: headline ("MOT due in 12 days"), plate, car, date, status pill, and the right action (Book / Update the date / Add the date). |
| H4 | "Your next visit" shows the soonest upcoming booking with day, slot, place, car and status. |
| H5 | Quick actions: Book a visit, Rebook last visit (if any completed visit), Add a car, Refer a friend. |
| H6 | "Your cars": one card per car with MOT / Tax / Insurance / Service pills (icon + text + colour). Booked items read "Service booked 9 Dec". |
| H7 | Club strip shows tier and points or invites to join. |
| H8 | Home tab badge = repairs waiting + overdue items not booked in. |

### 6.3 Add a car — target: under 60 seconds

| Step | Content | Rules |
|---|---|---|
| 1 | Registration on a yellow plate input | Uppercases and strips spaces as you type; 2–8 letters/digits with at least one number; duplicate check; "Find my car" or "Add it by hand instead". |
| 2 | "Is this your car?" | Make, model, colour, year, fuel, MOT and tax from DVLA/DVSA. "Yes" / "No — try again". Manual path asks make + optional model. |
| 3 | Who drives it? | Me / My partner / Family member (+ first name) / Business. "Me" and "Business" move on automatically. |
| 4 | Mileage | ± 1,000 stepper and typeable; pre-filled from MOT history estimate; skippable. |
| 5 | Last service | In the last 6 months / 6–12 months ago / Over a year ago (auto-advance) or exact date (no future dates); skippable. |
| 6 | Insurance renewal | Big-target date picker (no past dates) + optional insurer; skippable. |

On finish: car saved, reminders rescheduled, the car's page opens with "Ford Fiesta added — reminders are set".

Lookup errors: not found → "We couldn't find that registration"; rate limited → "Too many lookups — try again in a minute"; offline → "No connection"; DVLA/DVSA down → offer manual entry.

### 6.4 Car page

| # | Requirement |
|---|---|
| V1 | Plate, name, colour · year · fuel · driver. |
| V2 | "What's due" list, most urgent first; each row shows date, source and status with the next action: **Book** (MOT, service) → booking flow pre-filled; **Done it** (tax, insurance, custom) → confirm then roll forward 12 months / repeat interval, or "Change the date instead"; **Add date** → date flow. Booked items show "Booked Wed 9 Dec" and no action. |
| V3 | "Add your own reminder" with presets (Tyres, Cambelt, Brake fluid, Air con re-gas, Breakdown cover, Warranty ends, Parking permit, Winter check) or free text, date, and repeat (once / yearly / every 2 years). |
| V4 | Service plan: interval months (6/12/24) and miles (6k/10k/12.5k/18k); copy explains "whichever comes first". |
| V5 | Mileage: today's estimate with its basis (customer figure / N MOT readings / default) and "Update mileage". |
| V6 | MOT history: last four tests (result, date, mileage, advisories) with the OGL attribution; advisories from the latest test shown as a banner with "Get these checked" → repair booking pre-filled with the advisory text. |
| V7 | Visits with Drive Precise for this car. |
| V8 | Remove car (confirm; history kept). Sticky "Book with Drive Precise" button. |

### 6.5 Book / rebook — target: under 45 seconds (rebook under 20)

| Step | Content | Rules |
|---|---|---|
| 1 | Which car? | Skipped if launched from a car or there's only one car. Tap = next. |
| 2 | What do you need? | Full service, Interim service, MOT prep, Warning light or fault, Brakes, Something else — each with one-line description and typical duration. Skipped on rebook / when launched from a due item. Tap = next. |
| 3 | When suits you? | Next 18 working days (Mon–Sat, from tomorrow) as big day cards + Morning 8–12 / Afternoon 12–5. |
| 4 | Where's the car? | Home / Work (saved addresses shown) / Somewhere else (address or postcode). A new home/work address is saved to the profile. |
| 5 | Anything we should know? | Optional notes (pre-filled with MOT advisories when coming from them). |
| 6 | Check and send | Summary + "Nothing is charged now. If we find extra work, you'll approve it in the app first." → **Request booking**. |

Result: booking created as **Requested**; success screen; push when Drive Precise confirms. Server rejects dates before tomorrow and forces status/price.

### 6.6 Bookings tab

Upcoming / History segmented control; each card shows job, date, slot, car, status pill and price. "Rebook: Full service" button for the last completed job. History footer: total spent and visit count. Booking page: status timeline (Requested → Confirmed → Being worked on → Done), address, notes, work done, total, link to any quote, cancel (only Requested/Confirmed and before the day), "Book this again".

### 6.7 Repair approvals — target: under 30 seconds

| # | Requirement |
|---|---|
| R1 | Mechanic's note, then one card per item: urgency pill (Safety — fix now / Needs doing soon / Can wait, each with icon and explanation), title, price, reason. |
| R2 | Each item has two large radio buttons: **Approve** / **Not now**. "Approve safety items only" shortcut. |
| R3 | Sticky footer shows the approved total live (announced to screen readers) and "Send my decision", enabled once every item has a choice. |
| R4 | Sending asks for Face ID / Touch ID / fingerprint / passcode with "Approve £X of work". |
| R5 | Server records decisions once; prices can't be changed by the client; answered quotes become read-only. |

### 6.8 Reminders

| # | Requirement |
|---|---|
| N1 | On by default; first enable asks for notification permission; if refused, explain how to allow it. |
| N2 | Lead times (multi-select): 2 months, 1 month, 14 days, 7 days, 1 day, on the day. Default 1 month, 7 days, 1 day. At least one must stay selected. |
| N3 | Time of day: 8am, 9am (default), noon, 6pm. |
| N4 | Per type on/off: MOT, Tax, Insurance, Service, My own reminders. |
| N5 | Scheduled locally whenever cars, bookings or preferences change; cleared on sign-out; capped at 60. |
| N6 | Tapping a reminder opens the booking flow pre-filled (bookable items) or the car page. |
| N7 | Server push (via Expo) for: booking confirmed, work started, job done (with price), booking cancelled, extra work found. |

### 6.9 Car Club

| # | Requirement |
|---|---|
| C1 | Not a member: benefits and one-tap "Join the Car Club — it's free" (+50 points). |
| C2 | Member: tier card (Steel / Silver from 500 / Gold from 1,500), points, progress to next tier. |
| C3 | Offers show cost and minimum tier; "Claim" only when allowed, otherwise the reason ("Unlocks at Silver", "150 more points needed"); claimed offers show "We'll apply it at your next visit". |
| C4 | Referral code shown large with Share (native share sheet) and "Invite by name"; referrals list with Invited / Booked / Rewarded. |
| C5 | Points: +100 per completed visit, +250 when a referred friend's first visit completes — awarded by the server, never the app. |

Tier perks and offers in this build are **examples** to be set by Drive Precise.

### 6.10 Me

Details (name, mobile, home and work address) · Reminders (§6.8) · Sign-in and security (app lock with the phone's biometric, add passkey, note that approvals use biometrics) · Accessibility and display (§9) · Family garage · Talk to Drive Precise (call / WhatsApp / email, shown only when configured) · About (privacy policy, terms, version, company number) · Sign out · Delete my account (explains what is deleted and kept, confirms, then biometric).

### 6.11 Family garage

"Invite someone" creates a 7-day code `FAM-XXXXXX` and opens the share sheet; "Join family garage" with a code moves the person into that household (bringing their cars if they were on their own). Everyone in a household sees the same cars, bookings and quotes, and each gets reminders on their own phone.

## 7. Care engine rules

| Item | Rule |
|---|---|
| Status | Overdue < 0 days; Due soon ≤ 30 days; All good > 30; Needs a date when unknown. |
| MOT | MOT expiry from DVLA (`motExpiry`) or the latest passed DVSA test; if no tests yet, first registration + 3 years (GB). |
| Tax | DVLA `taxDueDate`; `SORN` → nothing to do. |
| Insurance | Customer-entered renewal date. |
| Service | Earlier of: last service + interval months; or the date the odometer is projected to reach last-service mileage + interval miles. |
| Miles per year | Customer figure if set; else slope between the newest MOT reading and the oldest within 6 years (≥ 300 days apart), clock-backs ignored, clamped 500–50,000, rounded to 100; else 8,000 (labelled as an assumption). |
| Ranking | Overdue (most late first) → soonest due → needs a date → fine. |
| Booked in | An upcoming Requested/Confirmed/In-progress booking for the same car covers Service (full/interim) and MOT (MOT prep): no "next up", no reminder, pill reads "booked". |
| Reminder plan | For each dated item and each chosen lead time: notify at the chosen hour on (due date − lead) if that's still in the future. |

All rules are unit tested in `src/lib/__tests__/schedule.test.ts`.

## 8. Data

| Entity | Key fields | Who writes |
|---|---|---|
| Profile | name, email, phone, home/work address | customer |
| Household / members / invites | one household per person | server functions |
| Vehicle | registration, make/model/colour/fuel/year, first registered, MOT/tax/insurance dates, mileage, service plan, MOT history (JSON), custom reminders (JSON) | customer (any household member) |
| Booking | car, job, date, slot, location, address, notes, status, price, summary, TechMan ref | customer creates *requested*; staff update |
| Quote + items | note, items (title, reason, urgency, price, decision) | staff create; customer answers via RPC |
| Club member / ledger / redemptions / referrals | points, code, redeemed offers | server functions only |
| Offers | title, detail, cost, min tier | staff |
| Push tokens, reminder prefs | per user | customer |

Schema and security rules: `supabase/migrations/20261203000000_init.sql`.

## 9. Accessibility specification

| Area | Requirement |
|---|---|
| Text scaling | Respects system font size with no cap on body text; in-app ×1.0 / ×1.15 / ×1.3 on top; no truncation of important text. |
| Contrast | ≥ 4.5:1 for text, ≥ 3:1 for UI boundaries in light and dark; high-contrast theme (black/white/yellow, 2-pt borders). |
| Colour independence | Status = icon + word + colour. |
| Targets | ≥ 48 × 48 pt; primary buttons 56 pt tall. |
| Screen readers | Roles (button, switch, radio, header, summary), labels, states (selected, checked, disabled, busy), hints for non-obvious actions; plates spelled out; step announcements; toasts announced; live total on repairs. |
| Motion | Respects Reduce Motion (and in-app override); no essential information conveyed by animation. |
| Input | No timed interactions; no drag-only gestures; date picker uses big buttons instead of wheels; numbers can be typed or stepped. |
| Language | Plain English, sentence case, no jargon without explanation ("SORN — Declared off the road"). |
| Haptics | Optional light tap feedback; success haptic on approval. |

## 10. Non-functional requirements

| Area | Target |
|---|---|
| Platforms | The iOS and Android versions supported by Expo SDK 58; passkeys need iOS 16+ / Android 9+. Phone first, tablet supported. |
| Performance | Cold start to Home < 2 s on a mid-range phone; every screen usable offline from cache. |
| Privacy | No ads, no tracking SDKs, no data sold. Data minimisation: only what's needed to look after the car and book visits. UK GDPR: account deletion in-app; privacy policy linked. |
| Security | RLS on every table; server-side validation; secrets only in Supabase; tokens in Keychain/Keystore; biometric confirmation for approvals. |
| Reliability | DVLA/DVSA failures degrade to manual entry; sync failures keep local copy and show a banner. |
| Rate limits | 30 vehicle lookups per customer per hour (configurable). |

## 11. Success metrics (from the database, no tracking SDK)

- % of customers with ≥ 1 car and reminders on
- Bookings per customer per year; share of bookings started from a reminder or "Rebook"
- Median time from quote sent → answered; approval rate by urgency
- Club join rate; referrals → completed first visits

## 12. Roadmap

| Release | Items |
|---|---|
| 1.1 | Live availability from the Control Centre; photos/video on quote items; Stripe payment links; add booking to calendar; email digest of what's due this month |
| 1.2 | Home-screen widget; Apple Wallet / Google Wallet club card; App Intents ("When's my MOT?") |
| 2.0 | Inspection and brokerage service (valuations, sell / scrap / donate / source next car) built on the same garage data |
