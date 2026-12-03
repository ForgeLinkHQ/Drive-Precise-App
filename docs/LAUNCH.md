# Launch checklist — from this repo to the App Store and Google Play

Work top to bottom. Items marked ⏱ have waiting time, so start them first.

## 0. Decisions to make first

- [ ] **Domain** for passkeys and links (the config assumes `driveprecise.co.uk` — change `DP_DOMAIN` in `.env` / EAS env and `supabase/config.toml` if yours is different).
- [ ] **Bundle ID / package name** — default `uk.co.driveprecise.app` (`DP_BUNDLE_ID`). This can never change after the first store upload.
- [ ] **Business details** in `src/lib/catalogue.ts` → `BUSINESS`: phone, WhatsApp, email, privacy policy URL, terms URL.
- [ ] **Services, Car Club perks and offers** in `src/lib/catalogue.ts` and the `offers` table — the shipped ones are examples.
- [ ] **App icon and splash** — replace `assets/icon.png`, `assets/splash-icon.png` and the Android adaptive icon layers with the steel/gold Drive Precise mark (1024 × 1024 PNG, no transparency for iOS).

## 1. Accounts ⏱

| Account | Cost | Notes |
|---|---|---|
| **D-U-N-S number for Drive Precise Ltd** ⏱ | Free | Needed by both stores for an organisation account. Check whether one already exists; ForgeLink's doesn't cover Drive Precise. |
| **Apple Developer Program** (organisation) ⏱ | Annual fee | Enrol as Drive Precise Ltd so the store shows the company name. |
| **Google Play Console** (organisation) ⏱ | One-off fee | An organisation account avoids the 12-tester / 14-day closed test that new personal accounts need. |
| **Expo** (EAS) | Free tier is fine to start | `npx eas-cli@latest login` |
| **Supabase** | Free tier to start; Pro for production backups | New project in the London region (`eu-west-2`). |
| **DVLA Vehicle Enquiry API key** ⏱ | Free | <https://register-for-ves.driver-vehicle-licensing.api.gov.uk/> — ask for UAT and live keys; estimate monthly volume honestly. |
| **DVSA MOT History API** ⏱ | Free | <https://documentation.history.mot.api.gov.uk/mot-history-api/register> — you'll get a client ID, client secret, token URL and API key. Diary the 2-year client-secret expiry. |

## 2. Supabase

```bash
npm i -g supabase           # or use npx supabase
supabase login
supabase link --project-ref <ref>
supabase db push            # runs supabase/migrations/*
```

1. **Auth → Providers**
   - **Email**: enable; in *Email Templates → Magic Link / OTP* make the email show `{{ .Token }}` (the 6-digit code) rather than only a link.
   - **Apple**: add your bundle ID (`uk.co.driveprecise.app`) to *Client IDs* for native sign-in. Create a Services ID + key in Apple Developer only if you also want Apple sign-in on the web.
   - **Google**: create an OAuth client (Web) in Google Cloud, add the client ID/secret; add `driveprecise://auth/callback` to *Redirect URLs*.
   - **Passkeys**: *Authentication → Passkeys* → enable; RP ID = your domain; display name "Drive Precise"; origins = `https://<domain>` and `android:apk-key-hash:<base64url SHA-256 of the Play app-signing certificate>`.
2. **Secrets**
   ```bash
   supabase secrets set \
     DVLA_VES_API_KEY=... \
     DVSA_CLIENT_ID=... DVSA_CLIENT_SECRET=... DVSA_API_KEY=... \
     DVSA_TOKEN_URL=https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/token \
     NOTIFY_WEBHOOK_SECRET=$(openssl rand -hex 24) \
     EXPO_ACCESS_TOKEN=...      # optional: Expo "enhanced push security"
   # while testing against DVLA UAT:
   supabase secrets set DVLA_VES_URL=https://uat.driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles
   ```
3. **Functions**
   ```bash
   supabase functions deploy vehicle-lookup
   supabase functions deploy delete-account
   supabase functions deploy notify-customer --no-verify-jwt
   ```
4. **Database webhooks** (*Database → Webhooks*): two hooks → HTTP POST to `https://<ref>.supabase.co/functions/v1/notify-customer` with header `x-webhook-secret: <NOTIFY_WEBHOOK_SECRET>`:
   - table `bookings`, event **Update**
   - table `quotes`, event **Insert**
5. **Staff access**: sign up in the app with your own email, then run
   `insert into staff (user_id, name) select id, 'Owner' from auth.users where email = 'you@…';`
6. **Backups**: on Pro, turn on point-in-time recovery.

## 3. Your domain (passkeys + links) ⏱ DNS

Serve these two files over HTTPS with `Content-Type: application/json` (no redirects):

| URL | Template |
|---|---|
| `https://<domain>/.well-known/apple-app-site-association` | `docs/well-known/apple-app-site-association` — replace `TEAMID` with your Apple Team ID |
| `https://<domain>/.well-known/assetlinks.json` | `docs/well-known/assetlinks.json` — replace the fingerprint with the **app signing** SHA-256 from Play Console → App integrity |

Also publish a **privacy policy** and **terms** page and put the URLs in `BUSINESS`.

## 4. App config and builds

```bash
cp .env.example .env                       # local development
npx eas-cli@latest init                    # creates the EAS project → set EAS_PROJECT_ID
# put the public values into EAS for each environment:
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon> --visibility plaintext
npx eas-cli@latest env:create --environment production --name EAS_PROJECT_ID --value <id> --visibility plaintext
# repeat for development / preview

npx eas-cli@latest build --profile development --platform all   # test on real phones (Apple sign-in, passkeys, push)
npx eas-cli@latest build --profile production --platform all
```

EAS creates and stores the iOS certificates/profiles and the Android upload key. Push credentials: run `npx eas-cli@latest credentials` → iOS → set up a push key (APNs); Android uses FCM v1 — upload the Google service account key when prompted.

## 5. Test before review

- [ ] Real phones: iPhone with Face ID, Android with fingerprint; one older/smaller device.
- [ ] Sign in with each method; add a passkey; sign out; sign in with the passkey.
- [ ] Add a car by registration (UAT test plates from the DVLA docs first, then a real plate); add one by hand.
- [ ] Book, cancel, rebook. In the dashboard: confirm → push arrives; create a quote → push arrives → approve with Face ID; complete → points appear.
- [ ] Reminders: set a custom reminder for tomorrow with "1 day before / on the day" and check it fires.
- [ ] Family: invite a second account, join, check both see the cars.
- [ ] Accessibility pass: VoiceOver and TalkBack through every flow; largest system text + "Largest" in-app; high contrast; Reduce Motion.
- [ ] Delete account; check the data is gone in Supabase.
- [ ] Turn on airplane mode: app still opens and shows cars; banner on save.

## 6. App Store (iOS)

1. App Store Connect → *My Apps* → **+** → bundle ID `uk.co.driveprecise.app`, name "Drive Precise", SKU `drive-precise-ios`.
2. Paste listing text from [STORE_LISTING.md](STORE_LISTING.md); category **Lifestyle** (secondary **Utilities**); age rating 4+.
3. **App Privacy**: answer from STORE_LISTING.md (§ App Privacy); no tracking.
4. **Screenshots**: 6.9" iPhone (1320 × 2868) and 13" iPad if `supportsTablet` stays on. Use a real build with demo-like data.
5. **App Review information**: reviewers can't receive your sign-in codes, so create a reviewer user with a password in Supabase (*Authentication → Users → Add user*, e.g. `review@<domain>`), set `EXPO_PUBLIC_REVIEW_EMAIL` to that address in the production EAS environment, and give Apple the email + password. Typing that one email shows a password box instead of sending a code. Seed the account with a car, a booking and a quote so every feature can be seen.
6. `npx eas-cli@latest submit --platform ios` → TestFlight → internal testing → submit for review.

## 7. Google Play (Android)

1. Play Console → *Create app* → "Drive Precise", app, free.
2. Complete *App content*: privacy policy URL, ads (none), app access (the reviewer email + password from §6.5), content rating questionnaire, target audience 18+, **Data safety** (from STORE_LISTING.md), government apps: no, financial features: none.
3. Store listing from STORE_LISTING.md; category **Auto & Vehicles**; phone screenshots (min 2) + 512 × 512 icon + 1024 × 500 feature graphic.
4. `npx eas-cli@latest submit --platform android` (uploads to *Internal testing* as a draft per `eas.json`) → test → promote to *Production*.
5. Copy the **app signing** certificate SHA-256 into `assetlinks.json` and the Supabase passkey origins.

## 8. After launch

- `npx eas-cli@latest update --channel production` ships JS-only fixes without a store review.
- Watch Supabase logs for `lookup` events with `dvla: "error"` / `dvsa: "error"`.
- Diary: DVSA client-secret expiry (2 years), Apple membership renewal, certificate renewals (EAS reminds you).
- Northern Ireland customers: first MOT is at 4 years there (the app uses 3); the DVSA record overrides once the car has a test.
