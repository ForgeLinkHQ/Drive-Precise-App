# Research notes — December 2026

What existing UK car apps do, which public data the app can use, and the platform rules that shaped the build. Links are to the sources checked on 3 December 2026.

## 1. Apps customers already use

| App | What it does well | What it lacks for Drive Precise customers |
|---|---|---|
| [Vehicle Smart](https://apps.apple.com/gb/app/id1126552896) | DVLA MOT & tax status, full DVSA MOT history, reminders for MOT, tax, insurance, breakdown and servicing, custom reminders, vehicle checks | Not tied to a garage — reminders don't turn into a booking |
| [AutoMate AI: MOT & Tax Alerts](https://apps.apple.com/app/id6759831372) | Built for multi-car households; fetches MOT and tax from DVLA, insurance entered manually; green / amber / red dashboard | No booking, no service prediction |
| [Caura](https://apps.apple.com/gb/app/caura/id1490849056) | Tax, MOT and insurance reminders; insurance quotes and paying tax/insurance in-app | Admin only — no servicing or repairs |
| [KnowYourCar](https://apps.apple.com/gb/app/knowyourcar/id1319888597) | Live MOT and tax status, reminders, custom service/tyre reminders, reliability stats | Generic garage recommendations |
| [Carhoo!](https://apps.apple.com/gb/app/carhoo-mot-tax-car-check/id6670216090) | Book MOT/service/repairs, collection service, AI diagnostics, ULEZ checks | Marketplace, not your mechanic |
| [My Favourite Garage (Unipart)](https://apps.apple.com/gb/app/unipartner/id1358095646) | Closest model: register with your garage, automated tax/MOT/service reminders, "ready for collection" messages, approve work without calls, book MOT & services | Network app, dated UI; reviewers mention missing features |
| [PayByPhone / 1link](https://www.paybyphone.co.uk/drivers/trusted-network) | Job sheet → specialist review → **in-app approval** of extra work with a clear breakdown | Only for their network |
| [Umoto](https://apps.apple.com/ml/app/umoto/id6469590665) | Service history storage, booking, messaging with the garage | Small network |
| [BookMyGarage](https://bookmygarage.com/about/) | Price comparison and booking at scale (20 million+ drivers have compared prices) | Price-led; no relationship with one mechanic |

**What we took:** the traffic-light, all-cars dashboard (Vehicle Smart, AutoMate); automatic DVLA/DVSA dates with manual insurance (everyone does this — there's no insurance-date API); garage-branded booking and approvals (My Favourite Garage, 1link).

**Where Drive Precise's app is different**

1. **One mechanic, end to end** — every reminder ends in "Book with Drive Precise"; approvals go straight to the person doing the work.
2. **Mobile-first booking** — "Where's the car?" (home / work / elsewhere) instead of choosing a garage.
3. **Service timed by real mileage** — miles per year from MOT odometer history, not a fixed 12-month guess.
4. **No nagging about booked jobs** — reminders stop once it's booked in.
5. **Car Club** with tiers, points and referrals, which none of the reminder apps offer.
6. **Accessibility first** — text size, high contrast, screen reader and reduced motion designed in, not bolted on.

## 2. Garage software in the loop

Drive Precise's retail jobs run through **TechMan**. TechMan's GMS includes a customer portal and integrates with booking platforms such as [WhoCanFixMyCar](https://iaaf.co.uk/news/techman-partners-with-whocanfixmycar-com-to-streamline-bookings) and [BookMyGarage](https://iaaf.co.uk/news/techman-partners-with-bookmygarage-com-at-automechanika-birmingham-2023), and offers an MOT expiry refresh against DVSA data. A [Capterra reviewer](https://www.capterra.com/p/172835/TechMan/reviews/) complained there is no direct accounts API. So this app keeps its own bookings table with an `external_ref` column for the TechMan job number, and the Control Centre is the bridge — no dependency on a TechMan API.

## 3. Vehicle data

### DVLA Vehicle Enquiry Service (VES) — free, by registration

- `POST https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles` with `{ "registrationNumber": "AB12CDE" }` and header `x-api-key`. UAT host: `uat.driver-vehicle-licensing.api.gov.uk`. ([guide](https://developer-portal.driver-vehicle-licensing.api.gov.uk/apis/vehicle-enquiry-service/vehicle-enquiry-service-description.html))
- Fields used: `make`, `colour`, `fuelType`, `yearOfManufacture`, `monthOfFirstRegistration`, `yearOfFirstRegistration`, `taxStatus` (Taxed / SORN / Untaxed / Not Taxed for on Road Use), `taxDueDate`, `motStatus`, **`motExpiry`** (not `motExpiryDate`). ([v1.2.0 spec](https://developer-portal.driver-vehicle-licensing.api.gov.uk/apis/vehicle-enquiry-service/v1.2.0-vehicle-enquiry-service.html))
- Doesn't return keeper, address or insurance data.
- Register: <https://register-for-ves.driver-vehicle-licensing.api.gov.uk/>

### DVSA MOT History API — free, by registration

- The old API was deprecated on 1 September 2025; existing users must register again for the new one. ([old docs](https://dvsa.github.io/mot-history-api-documentation), [register](https://documentation.history.mot.api.gov.uk/mot-history-api/register))
- Auth: OAuth 2.0 client credentials (client ID + secret, token URL containing your tenant ID, scope `https://tapi.dvsa.gov.uk/.default`) **plus** an `X-API-Key`. Access tokens last 60 minutes; client secrets expire every 2 years with email warnings at 30 and 14 days. ([authentication](https://documentation.history.mot.api.gov.uk/mot-history-api/authentication))
- Covers GB and Northern Ireland vehicles. ([api.gov.uk](https://www.api.gov.uk/dvsa/mot-history-api/))
- The edge function reads `motTests[].completedDate`, `testResult`, `expiryDate`, `odometerValue`, `odometerUnit`, `defects[].type/text`, and `motTestDueDate` for cars with no test yet — **check these names against the specification in your DVSA developer account when you get access**; the parser is defensive and covered by `supabase/functions/vehicle-lookup/merge_test.ts`.
- Display rule: MOT data must carry the Open Government Licence attribution (shown under MOT history in the app).

### Service schedules

Neither DVLA nor DVSA publish manufacturer service intervals. v1 uses the customer's interval (6/12/24 months, 6k–18k miles) with mileage prediction. Options for exact OEM schedules later: HaynesPro or Autodata (both already inside TechMan), or a paid VRM data API such as [UK Vehicle Data](https://ukvehicledata.co.uk/Our-VRM-Data-apis) or [CheckCarDetails](https://api.checkcardetails.co.uk) (published per-lookup prices, e.g. £0.02 for MOT history).

### Insurance

There is no public API for insurance renewal dates (askMID is a status check, not an integration), so every reminder app asks the driver — as this one does.

## 4. Sign-in

- **Supabase Auth passkeys** entered beta on 28 May 2026. The JS client needs `auth.experimental.passkey = true` (supabase-js ≥ 2.105). Low-level methods `passkey.startRegistration / verifyRegistration / startAuthentication / verifyAuthentication` let a native app run the ceremony itself (this app uses `react-native-passkeys`). A user must be signed in to register a passkey. The relying-party ID is a bare domain you own; Android app origins use `android:apk-key-hash:<sha256>`. ([guide](https://supabase.com/docs/guides/auth/passkeys), [changelog](https://supabase.com/changelog/46458-passkeys-for-supabase-auth-beta))
- **Sign in with Apple** — required alongside Google sign-in on iOS under App Review guideline 4.8 (login services). Native flow: `expo-apple-authentication` → `supabase.auth.signInWithIdToken` with a hashed nonce.
- **Google** — Supabase OAuth with PKCE in an in-app browser session (`expo-web-browser`), so no Google SDK is needed.
- **Email** — 6-digit one-time code (no magic-link deep linking to go wrong).

## 5. Platform rules that affect launch

- **Google Play testing requirement:** personal developer accounts created after 13 November 2023 must run a closed test with at least 12 testers opted in for 14 consecutive days before production. ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/14151465)) Organisation accounts (which need a D-U-N-S number) are widely reported as exempt — **register Google Play as Drive Precise Ltd**.
- **Apple:** in-app account deletion is required for apps with account creation (guideline 5.1.1(v)) — built in. Apps offering third-party login must offer an equivalent privacy-focused option such as Sign in with Apple (4.8) — built in. Organisation enrolment also needs a D-U-N-S number.
- **iOS local notification limit:** 64 pending per app — the reminder planner caps at 60.
- **Expo:** latest is SDK 58 (React Native 0.88, built for iOS 27). Expo Go can't do push on Android or passkeys/Apple sign-in — use a development build.
