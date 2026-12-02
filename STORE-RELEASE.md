# Putting Layover Logbook on Google Play and the App Store

Both apps open the live site (https://layoverlogbook.com/app.html) full screen, so every
update to the website reaches the apps at once. Store updates are only needed when the
`android/` or `ios/` folders change.

| | Android | iPhone |
|---|---|---|
| App ID (never changes) | `com.layoverlogbook.app` | `com.layoverlogbook.app` |
| Built by | GitHub Action "Build Android app" | GitHub Action "Build iPhone app" (cloud Mac) |
| Store account | Google Play Console, $25 once | Apple Developer Program, $99 a year |
| Selling Pro inside the app | Not allowed, hidden | Not allowed, hidden |

Pro is still sold on the website through Paddle. Inside both apps the upgrade screen says
Pro can't be bought in the app, and Pro unlocks when crew sign in with an account that
already has it. This follows Google Play's payments policy and App Store rule 3.1.3(b).

---

## Google Play

### 1. Account
1. Go to https://play.google.com/console and sign up ($25 once).
2. **Personal account:** Google requires a closed test with 12 testers for 14 days before
   the app can go public. **Organization account:** no tester rule, but it needs a free
   D-U-N-S number for your business (can take up to 30 days).

### 2. Signing key (do this once, keep the file and passwords safe forever)
On any computer with Java:
```
keytool -genkeypair -v -keystore upload.keystore -alias layover -keyalg RSA -keysize 2048 -validity 10000
```
Then in GitHub: repo → Settings → Secrets and variables → Actions → New secret:
- `ANDROID_KEYSTORE_BASE64`: the file as base64 (`base64 -w0 upload.keystore`)
- `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`layover`), `ANDROID_KEY_PASSWORD`

Run Actions → **Build Android app** → Run workflow. Download `LayoverLogbook.aab` from the
release "Layover Logbook for Android".

### 3. Create the app in Play Console
- App name: **Layover Logbook** · Default language: English · App · Free
- Upload `LayoverLogbook.aab` to **Testing → Closed testing** (personal account) or
  **Production** (organization account). Accept Play App Signing.
- **Privacy policy:** https://layoverlogbook.com/privacy-policy.html
- **Delete account URL:** https://layoverlogbook.com/delete-account.html
- **App access:** give a test account (email + password) and an invite code, because the crew
  feed is for crew only.
- **Ads:** No ads.
- **Content rating:** questionnaire → it has user-generated content (crew feed, chat) with
  report and block.
- **Target audience:** 18 and over.
- **Data safety:** collects email (account), approximate location (app functionality, not
  stored), photos and videos (crew feed, user can delete), user content (posts, comments,
  messages); data encrypted in transit; users can request deletion. No data shared or sold.
- **Category:** Travel & Local.

---

## App Store (no Mac needed)

### 1. Account
1. Join the Apple Developer Program at https://developer.apple.com/programs/ ($99 a year).
   An individual account is fine; your name shows as the seller.

### 2. Create the app record
1. https://appstoreconnect.apple.com → Apps → + → New App.
2. Platform iOS, name **Layover Logbook**, language English, bundle ID
   `com.layoverlogbook.app` (if it isn't in the list, register it first at
   developer.apple.com → Certificates, IDs & Profiles → Identifiers → +, App IDs), SKU
   `layoverlogbook`.

### 3. API key for the cloud Mac
1. App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys → +.
   Name it GitHub, access **Admin** (needed so it can create the signing certificate).
2. Download the `.p8` file (only possible once). Note the **Key ID** and **Issuer ID**.
3. Your **Team ID** is at developer.apple.com → Account → Membership details.
4. Add these GitHub secrets: `APPSTORE_KEY_ID`, `APPSTORE_ISSUER_ID`,
   `APPSTORE_KEY_P8` (the whole text of the .p8 file), `APPLE_TEAM_ID`.

Run Actions → **Build iPhone app** → Run workflow. After 10–30 minutes the build shows in
App Store Connect → TestFlight. Install TestFlight on your iPhone to try it before review.

### 4. Submit for review
- Screenshots: 6.9" iPhone (1320 × 2868). Take them from the iPhone app.
- **Privacy policy URL:** https://layoverlogbook.com/privacy-policy.html
- **App Privacy:** same answers as Google's Data safety above. No tracking.
- **Age rating:** 18+ is safest because of the open crew feed and chat.
- **Sign-in information for review:** a test account and an invite code (required: the crew
  feed is locked).
- **Review notes** (paste):
  > Layover Logbook is a planning app for airline cabin crew: rest and fatigue planning
  > around a roster, places near the layover hotel using location, a spending logbook,
  > and a crew-only feed. Crew posts can be reported and authors blocked from the ··· menu
  > on each post. Accounts can be deleted in Notebook → Account and data → Delete account.
  > Pro is purchased on our website only; the app offers no purchase and no link to buy.
  > Sign in with Apple is offered alongside Google sign-in.

---

## Sign in with Google and Apple

Crew tap **Continue with Google** (or Apple) instead of typing an email and password. It
works on the website, Android and iPhone. On the phone apps it opens the phone's own
browser or Apple's secure sign-in sheet, because Google blocks sign-in inside apps.
Crew who sign in this way still need an invite code to join the crew feed.

The buttons stay hidden until you switch each one on in `config.js` (`login: { google: true }`).
The **iPhone app only shows Google when Apple is on too**: App Store rule 4.8 requires Sign in
with Apple in any app that offers Google sign-in.

Supabase callback address (used below): `https://zzgtxastnmxzffygdkrg.supabase.co/auth/v1/callback`

### Supabase, once for both
Authentication → URL Configuration → Redirect URLs → add:
- `https://layoverlogbook.com/**`
- `https://layoverlogbook.github.io/**`
- `layoverlogbook://auth`

### Google (free, about 10 minutes)
1. https://console.cloud.google.com → create a project called **Layover Logbook**.
2. Google Auth Platform → **Branding**: app name Layover Logbook, your support email,
   home page https://layoverlogbook.com, privacy https://layoverlogbook.com/privacy-policy.html,
   terms https://layoverlogbook.com/terms.html, authorised domain `layoverlogbook.com`
   and `supabase.co`.
3. **Audience**: External → **Publish app** (so anyone can sign in, not only test users).
4. **Clients** → Create client → Web application.
   - Authorised JavaScript origins: `https://layoverlogbook.com`
   - Authorised redirect URIs: the Supabase callback address above.
5. Copy the Client ID and Client secret into Supabase → Authentication → Sign In / Providers →
   **Google** → Enable → Save.
6. In `config.js` set `google: true`.

### Apple (needs the Apple Developer account)
1. developer.apple.com → Certificates, IDs & Profiles → Identifiers → `com.layoverlogbook.app`
   → tick **Sign in with Apple** → Save.
2. Identifiers → + → **Services IDs** → identifier `com.layoverlogbook.web` → tick Sign in
   with Apple → Configure: domain `zzgtxastnmxzffygdkrg.supabase.co`, return URL the
   Supabase callback address above.
3. Keys → + → tick Sign in with Apple → download the `.p8` file and note the Key ID.
4. Supabase → Sign In / Providers → **Apple** → Enable. Client IDs: `com.layoverlogbook.web`.
   Secret key: make it with the generator in Supabase's Apple guide
   (https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) from your Team ID,
   Key ID and `.p8` file.
5. In `config.js` set `apple: true`.

**Put a reminder in your calendar:** Apple's secret key expires after 6 months. Make a new
one with the same `.p8` file and paste it into Supabase before then, or Apple sign-in stops.

---

## Store listing text

**Short description (80 characters)**
Layover planner for airline crew: rest, roster, places nearby and crew tips.

**Full description**
Layover Logbook is made by cabin crew, for crew of every airline.

• Today: upload your roster picture and see where you are, your destinations, flight
  numbers and what every airport code means.
• Rest and legality: fatigue and rest planning, roster checks and days off together.
• Explore: places to eat, see and rest near your layover hotel, using your location.
• Crew feed: tips, reviews, photos and videos from crew, crew deals, roster swaps and
  airline news. Crew only, with invite codes, report and block.
• Works offline in flight mode once opened.

Pro (bought on layoverlogbook.com) adds Money: spending in any currency, allowances,
the cost of each layover, Excel export, the full crew feed and AI connection.

Keywords (App Store, 100 characters):
cabin crew,flight attendant,layover,roster,pilot,airline,crew rest,fatigue,trip,allowance
