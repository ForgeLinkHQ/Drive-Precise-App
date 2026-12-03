# Launch checklist: from this repo to the App Store and Google Play

Work top to bottom. Start the items marked ⏱ first, because they involve waiting.

The app has no backend of its own. Steps 2 and 3 switch on the two systems it depends on: the **Control Centre** (`ForgeLinkHQ/budget-accounting-forgelink`) and the **website** (`ForgeLinkHQ/drive-precise-website`).

## 0. Decisions to make first

- [ ] **Bundle ID / package name**: the default is `uk.co.driveprecise.app` (`DP_BUNDLE_ID`). It can never change after the first store upload.
- [ ] **Domain**: the default is `driveprecise.co.uk` (`DP_DOMAIN`). The app trusts that domain and `www.` for passkeys and for opening emailed `/account` links.
- [ ] **App icon and splash**: replace `assets/icon.png`, `assets/splash-icon.png` and the Android adaptive icon layers with the Drive Precise mark (1024 × 1024 PNG, no transparency for iOS). Never use the BMW roundel or M logo: Drive Precise is an independent BMW specialist.

## 1. Accounts ⏱

| Account | Notes |
|---|---|
| **D-U-N-S number for Drive Precise Ltd** ⏱ | Needed by both stores for an organisation account. |
| **Apple Developer Program** (organisation) ⏱ | Enrol as Drive Precise Ltd so the store shows the company name. Note the **Team ID**. |
| **Google Play Console** (organisation) ⏱ | An organisation account avoids the 12-tester, 14-day closed test that new personal accounts need. |
| **Expo (EAS)** | `npx eas-cli@latest login` |
| **DVLA Vehicle Enquiry API** and **DVSA MOT History API** ⏱ | The keys go into the **Control Centre's** environment (`DVLA_VES_API_KEY`, `DVSA_CLIENT_ID`, `DVSA_CLIENT_SECRET`, `DVSA_TOKEN_URL`, `DVSA_API_KEY`), never into the app. Diary the DVSA client-secret expiry (2 years). |

## 2. The Control Centre

Follow `docs/customer-platform.md` → *Setting it up* in the Control Centre repo. For the app, check in particular:

1. Migration `0029_customer_platform.sql` has been applied (`/system` shows it).
2. **Supabase → Authentication** on the Control Centre's project:
   - **Email**: with the six-digit code (`{{ .Token }}`) in the template.
   - **Apple**: add `uk.co.driveprecise.app` to *Client IDs* for native sign-in.
   - **Google**: an OAuth client.
   - **Passkeys**: RP ID = your domain. Origins: `https://<domain>`, `https://www.<domain>` and `android:apk-key-hash:<base64url SHA-256 of the Play app-signing certificate>`.
   - **Redirect URLs**: include `driveprecise://**`.
3. Push: set `EXPO_ACCESS_TOKEN` (Expo → Access tokens) in the Control Centre's environment, and make sure the dispatch cron (every 5 minutes) runs with `CRON_SECRET`.
4. Customers → Customer platform: business details, booking times, coverage. Add the store links (App Store URL and Play URL) once the app is live; the website shows them.

## 3. The website ⏱ DNS

The website serves the two files the phones read to trust this app. Set these in the website's Vercel environment:

| Variable | Value |
|---|---|
| `APP_BUNDLE_ID` | `uk.co.driveprecise.app` |
| `APP_APPLE_TEAM_ID` | your 10-character Apple Team ID |
| `APP_ANDROID_SHA256` | the **app signing** certificate SHA-256 from Play Console → App integrity (comma-separate to add the upload key for internal builds) |

Then check that `https://<domain>/.well-known/apple-app-site-association` and `https://<domain>/.well-known/assetlinks.json` return JSON with **no redirect**, on the bare domain and on `www`. Until the variables are set, both return 404, which is correct.

## 4. App config and builds

```bash
npx eas-cli@latest init                    # creates the EAS project → EAS_PROJECT_ID
# the public values, for each environment (development / preview / production):
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://<control-centre-ref>.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <publishable key> --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_CORE_API_URL --value https://<control-centre-address> --visibility plaintext
npx eas-cli@latest env:create --environment production --name EAS_PROJECT_ID --value <id> --visibility plaintext

npx eas-cli@latest build --profile development --platform all   # real phones: Apple sign-in, passkeys, push
npx eas-cli@latest build --profile production --platform all
```

EAS creates and stores the iOS certificates and the Android upload key. For push, run `npx eas-cli@latest credentials`: on iOS set up an APNs key; on Android upload the FCM v1 service-account key.

## 5. Test before review

- [ ] Real phones: an iPhone with Face ID, an Android with fingerprint, and one older or smaller device.
- [ ] Sign in with each method; add a passkey; sign out; sign in with the passkey. Sign in to the website with the same email and see the same cars.
- [ ] Add a car by registration, and one by hand (turn the DVLA key off in a test environment).
- [ ] Book a self-booking service (confirmed at once) and a quoted job (a request). Confirm the request in the console and check a push arrives. Set "on the way" and check the ETA shows.
- [ ] In the console, fill a sheet with a finding, send the follow-on quote, and check that a push arrives and the report opens. Approve two lines out of three with Face ID and check the approved lines become a job. Complete it and check the points appear.
- [ ] Car Club: join with a friend's code; redeem an offer; share an invite and open the link on another phone.
- [ ] Tap an emailed `/account/bookings/...` link on a phone with the app and check that the booking opens.
- [ ] Accessibility: VoiceOver and TalkBack through every flow; largest system text plus "Largest" in-app; high contrast; Reduce Motion.
- [ ] Airplane mode: the app opens with the saved snapshot, a date change queues, and the change sends when back online.
- [ ] Delete account; check the sign-in is gone in Supabase and the job history is still in the console.

## 6. App Store (iOS)

1. App Store Connect → *My Apps* → **+** → bundle ID `uk.co.driveprecise.app`, name "Drive Precise", SKU `drive-precise-ios`.
2. Paste the listing from [STORE_LISTING.md](STORE_LISTING.md). Category **Lifestyle** (secondary **Utilities**); age rating 4+.
3. **App Privacy**: answer from STORE_LISTING.md; no tracking.
4. **Screenshots**: 6.9" iPhone (1320 × 2868), and 13" iPad if `supportsTablet` stays on, taken from a real build.
5. **App Review information**: reviewers can't receive your sign-in codes.
   - Create a reviewer user with a password on the **Control Centre's** Supabase project (*Authentication → Users → Add user*, e.g. `review@<domain>`).
   - Set `EXPO_PUBLIC_REVIEW_EMAIL` to that address in the production EAS environment, and give Apple the email and password.
   - Sign in once as the reviewer, then in the console give that customer a car, a confirmed booking, a sent quote and a completed sheet, so every feature can be seen.
6. `npx eas-cli@latest submit --platform ios` (it asks for the App Store Connect app the first time), then TestFlight, internal testing, and submit for review.

## 7. Google Play (Android)

1. Play Console → *Create app* → "Drive Precise", app, free.
2. Complete *App content*:
   - Privacy policy URL: `https://<domain>/legal/privacy`.
   - Ads: none.
   - App access: the reviewer email and password from §6.5.
   - Content rating questionnaire; target audience 18+.
   - **Data safety**: from STORE_LISTING.md.
3. Store listing from STORE_LISTING.md; category **Auto & Vehicles**; phone screenshots, a 512 × 512 icon and a 1024 × 500 feature graphic.
4. `npx eas-cli@latest submit --platform android` uploads to *Internal testing* as a draft (see `eas.json`). Test, then promote to *Production*.
5. Put the **app signing** certificate SHA-256 into the website's `APP_ANDROID_SHA256` and the Supabase passkey origins (§2, §3).

## 8. After launch

- `npx eas-cli@latest update --channel production` ships JS-only fixes without a store review. A change to the API contract ships in the Control Centre first, then the app; `CUSTOMER_API_VERSION` stops an old app from misreading a new snapshot.
- Put the store links into Customers → Customer platform so the website shows them.
- Diary: DVSA client-secret expiry, Apple membership renewal, and certificate renewals (EAS reminds you).
- Northern Ireland customers: the first MOT there is at 4 years (the care engine uses 3); the DVSA record takes over once the car has had a test.
