# LiFE-OS

**Proof-backed climate action for homes and campuses.**

LiFE-OS is a web and Android app where households and college students earn points for the CO₂ their actions really save: **10 points for every kilogram**, one rule for every action. A bill with fewer units, a BLDC fan, a bus ride instead of a two-wheeler and a hostel switch-off patrol all go through the same CO₂ engine, and the evidence behind each one decides how much it counts. It is built for Tamil Nadu first: official TNPDCL bills, TNERC tariff slabs, PM Surya Ghar and the state's rooftop solar top-up.

**Live app: <https://life-os-catalyx.onrender.com>** · Android app: the **Download the app** button on the site.

The server runs on a free plan that sleeps when idle, so the first load can take about a minute. To look around without signing up, press a demo card on the welcome screen: **Kavya Raman** or **Arun Kumar** (households) or **Sunrise Solar Works** (installer). Demo accounts use sample data and are labelled as demos everywhere.

| Home | Campus |
| --- | --- |
| ![Home screen with the day's solar hours and evening peak](docs/screens/home.jpg) | ![Campus page with points, checked CO₂ and the event check-in](docs/screens/campus.jpg) |
| **Rewards** | **Rooftop solar** |
| ![Rewards page: green points from checked carbon cuts](docs/screens/rewards.jpg) | ![Rooftop solar planner for a Tamil Nadu home](docs/screens/solar.jpg) |

## The problem

India's move to clean energy is decided in homes and on campuses as much as in power plants. Homes used about a quarter of India's electricity in FY 2024-25, their use grows about 6% a year, and fans, coolers and ACs take about 40% of it. India also has 4.33 crore students in higher education: the next generation of bill-payers and the easiest group to bring together. Yet everyday climate action does not add up, for three reasons:

1. **Claims, not cuts.** Carbon and habit apps reward whatever a user ticks. Nothing is checked, so points inflate, leaderboards lose meaning, and no sponsor or government body can fund real rewards against them.
2. **No common measure.** A bill shows units and rupees; a campus drive shows a photo. Neither becomes kilograms of CO₂ that can be compared across homes, hostels or colleges.
3. **Intent that stalls.** Families want rooftop solar or efficient appliances but do not know the right size, the real cost after subsidy, or which installer to trust. PM Surya Ghar has reached about 50 lakh homes against its 1 crore target: the demand is real, but the gap is wide.

Sources: CLASP–BEE 2024 household survey and CEA data (reported by Down To Earth); AISHE 2021-22, Ministry of Education; MNRE figures for PM Surya Ghar (August 2026).

## How LiFE-OS solves it

**One measure.** Every action becomes kg of CO₂ with published factors: CEA's 0.71 kg CO₂ per kWh for the grid, per-km factors for vehicles, 42.3 kg per LPG cylinder. Points are always `10 × kg`, so a point means the same thing for a home in Madurai and a hostel in Chennai.

**Evidence decides the weight.** We keep two questions apart: *did the action really happen*, and *how big is the saving*.

| Evidence | What is checked | How the CO₂ saving is found | Counts |
| --- | --- | --- | --- |
| Official TNPDCL bill PDF | Units actually billed, read on the server; file checks catch edited PDFs | Measured: fall in units against the previous bill × grid factor | In full |
| Scanned bill (photo or PDF, read on the phone) | The readings add up to the billed units; one bill, one account | Measured, from the scanned units | In full |
| Odometer photo | Real kilometres driven between two readings | Measured: km × vehicle factor | In full |
| Appliance photo (LED, BLDC fan, 5-star label) | The appliance is there and installed | Calculated: power saved × stated hours × grid factor, with the assumption shown | In full |
| Solar water heater or rooftop solar photo | The system is installed | Calculated from PVGIS sunshine for that roof | In full, always checked by a person |
| Campus event QR check-in | The student attended | Calculated from the event and the student's usual travel | In full |
| Honor log (a habit nobody can photograph) | Nothing directly: friends second it, random spot-checks ask for a photo | Calculated | 25%, at most 20 points a day, never wins prizes |

**Rewards only for checked cuts.** Scratch cards come from checked bills, approved photos, odometer readings and habit streaks. Only a card earned by a checked cut can hold a real prize (a BLDC fan, an LED tube, a discount on a solar water heater, a solar site survey). Each prize has a fixed monthly stock paid for by a sponsor; with no sponsor or no stock left, the card gives points instead. Nobody is promised a prize that nobody is paying for.

**What one home can cut** (first year, from the app's own calculator, Chennai sunshine):

| Change | kg CO₂ a year | Points |
| --- | --- | --- |
| Four bulbs to LED | 155 | 1,555 |
| One BLDC ceiling fan | 126 | 1,264 |
| BEE 5-star fridge or AC | 142 | 1,420 |
| Solar water heater | 375 | 3,749 |
| Rooftop solar, 1 kW | 1,061 | 10,607 |

## Features

### For households

- **Footprint in a minute.** Start from last month's units, add LPG and travel, and see the working behind every number. Monthly history and trend after that.
- **Official bills.** The Android app opens TNPDCL's own pages (Quick Pay, bill PDF, bill status, receipts, account) inside the app and sends the bill PDF straight in for checking. On the web the household uploads the PDF. A photo of a paper bill can also be scanned on the phone; it is never uploaded.
- **Biggest cuts for this home.** Ranked by kg of CO₂ a year, with the rupees the TNPDCL bill would really drop by (zero while the home is inside its free units) and the upfront cost. Only equipment the home has is shown.
- **AI energy coach.** A short personal plan built from the home's own bills and the ranked cuts. It may not invent a kWh, rupee or subsidy figure, and it never sees a name, address or PIN.
- **Daily actions and nudges.** Tasks tied to the time of day (solar hours 10 AM to 3 PM, evening peak 6 to 10 PM) and today's weather; the server enforces the time windows.
- **Photo proofs and odometer readings** for the big changes, checked as described in [Photo checks](#photo-checks).
- **Rewards.** Green points, scratch cards, prize vouchers with a code, streaks, and levels from Sprout to Forest.
- **Rooftop solar planner.** Draw the roof on a satellite map, get PVGIS sunshine for that spot, TNERC slabs with Tamil Nadu's free units, PM Surya Ghar plus the state top-up, payback over a range, and quotes from installers.
- **Cleanest Hour planner.** Place the appliances the home really runs on a 24-hour ribbon and see what moving them out of the evening peak does.
- **Installers and quotes.** A map of installers by PIN code or distance, public bodies (TNPDCL, TEDA, the PM Surya Ghar portal) with source links, and private quote conversations. An administrator records when an installer was found on an official list, and households see that badge with the date.
- **Community.** Shared goals, opt-in leaderboards weighted by evidence, and a district board that needs at least 3 opted-in homes before a district is ranked.

### For colleges

- **Verified membership.** A coordinator registers the college with its AISHE code and official website. LiFE-OS reads the site to find the college's email domain (it skips look-alikes such as `bootstrap@4.6.1` in script links and refuses public mail such as Gmail). The college proves it owns the domain with a DNS TXT record `lifeos-verify=<token>` or an address published on its own site. Students join with a mailbox on that domain, confirmed through Google sign-in; colleges without student email let the coordinator approve students one by one. Membership lasts one academic season (from 1 June), so alumni drop off.
- **Three ways to log.** Suggested missions (switch-off patrol, bus-and-cycle week, hostel energy battle, e-waste drive, rooftop survey) run as events with a 6-digit QR code that changes every 30 seconds. Measured actions (km, kWh) go to the coordinator with a photo. Small habits are honor logs: 25% weight, at most 20 points a day, friends can second them, and 1 in 8 is spot-checked (a photo within 48 hours, or that week's honor points are wiped).
- **Fair travel savings.** Students say how they usually get to college when they join. A bus week counts only the change: 0.02 kg per km from a petrol two-wheeler, 0.14 from a car, nothing for students who already come by bus, cycle or on foot.
- **Fair boards.** Students, departments and hostels inside a college, and colleges by checked kg of CO₂ per active student, so a small college can beat a large one. A college needs 5 active students to be ranked.
- **Home and campus together.** A student can link their family home. Only savings made after linking count, and each home counts once per college.
- **For the institution.** A coordinator console runs events, reviews photos and spot-checks, approves members, and exports a CSV for green and energy audits and NAAC Criterion VII. Students get certificates with a QR code that anyone can check.

### For installers

An overview, local demand by area (shown only for areas with at least 5 homes), their own listing, a "get verified" step, quote requests with private replies, and voucher redemption for prizes.

### For administrators

Area totals with small groups hidden, a map, shared goals, installer listing review, photo and odometer review, and college approval. Administrator screens need an access code.

## Photo checks

With an AI key set, the AI looks at each proof photo first: Google Gemini (free tier: `gemini-3.5-flash-lite`, falling back to `gemini-helium` and `gemini-3.1-flash-lite` when Google is busy) with `GEMINI_API_KEY`, or Claude (`claude-opus-5-5`, with server-side fallback) with `ANTHROPIC_API_KEY`. Claude is used if both are set. The rules live in [`photo-policy.ts`](src/lib/calculations/photo-policy.ts):

| Photo | What happens |
| --- | --- |
| The exact same file was sent before | Refused at once (SHA-256 of the photo, kept after the photo is deleted) |
| Looks like an earlier photo (resized or re-saved) | Never approved automatically; a person decides, with a "looks like a photo sent before" warning (64-bit difference hash) |
| Claude is sure it is wrong, or it is a photo of a screen | Sent back at once with the reason |
| Claude says it matches, with confidence 0.8 or more | Approved automatically, unless it is a high-value claim (300 kg CO₂ a year or more, such as rooftop solar or a solar water heater, or an odometer jump over 1,000 km) or one of the 1 in 5 picked at random for a person |
| Anything else | Waits for an administrator, with Claude's notes beside it |

With no key set, every photo waits for a person. For odometers, Claude reads the km and compares it with the number typed. Claude never sees a name, address or PIN, and the photo is deleted once it is decided. Campus photos always go to the college's coordinator.

## Trust, security and privacy

- **Points are worked out only on the server.** The phone never sends points. Each task window pays once, enforced by a unique database key, so a second request at the same moment is refused by the database itself.
- **Sessions** use signed, httpOnly cookies. Every write must be JSON (a guard against cross-site forms on top of SameSite cookies). Sign-in, uploads and code entry are rate limited.
- **Google sign-in** runs the OpenID Connect code flow with PKCE and accepts only verified emails. Google does not allow its sign-in inside an app's WebView, so the Android app opens it in the phone's browser and gets a one-time, 3-minute ticket back.
- **Bills.** The TNPDCL PDF is read on the server and then thrown away; we keep the numbers, a fingerprint of the file, and the consumer number as a keyed one-way code plus its last 4 digits. One connection belongs to one account.
- **Data access.** Row level security is on for every table with no public policy, so the browser's key can read and write nothing. Only the server, holding the service-role key, touches data.
- **Privacy.** Leaderboards are opt-in. Area views show only areas with at least 5 homes. Proof photos are deleted after review. The [privacy page](https://life-os-catalyx.onrender.com/privacy) says what is kept, why, and who else handles it.

## How the numbers are calculated

| Output | Formula | Source and caveat |
| --- | --- | --- |
| Footprint | `kWh × grid factor + km × vehicle factor + cylinders × 42.3` | Factors in [`emission-factors.ts`](src/lib/calculations/emission-factors.ts), versioned and stored on every footprint record, so a new CEA value applies to new months without rewriting old ones. The grid factor (0.71 kg/kWh) is CEA's national average for FY 2024-25. |
| Points | `10 × kg CO₂ saved` | One rule for every action, at home and on campus ([`carbon-points.ts`](src/lib/calculations/carbon-points.ts)). A habit that cuts no CO₂ earns no points, even if it helps the grid. |
| Bill savings | `(previous kWh − this kWh) × grid factor × 10` points | Only for a drop of 5% to 50%, once per bill period. Under 5% is normal variation; over 50% (an empty home or a typing error) earns nothing. |
| Leaderboard score | Points weighted by evidence | Checked actions in full; a saving from bill units that were only typed in at 40%; a tick-box habit at 25% (50% once the home's bill is scanned) ([`ranking.ts`](src/lib/calculations/ranking.ts)). |
| Bill in rupees | TNERC Tariff Order No. 6 of 2025 slabs, two-month billing, Tamil Nadu free units | [`tn-tariff.ts`](src/lib/calculations/tn-tariff.ts). A planning figure: the government pays part of some slabs, so a real bill can be a little lower. |
| Solar size | `min(roof area × usable share ÷ 10 m² per kWp, yearly use ÷ yield)` | Yield from PVGIS 5.3 for the roof's own location (Chennai if PVGIS does not answer). Shade lowers the usable share. |
| Solar cost and payback | `(cost − PM Surya Ghar − Tamil Nadu top-up) ÷ yearly bill saving` | ₹30,000 a kW for the first 2 kW, ₹18,000 for the third, ₹78,000 at most; state top-up ₹5,000 / ₹10,000 / ₹22,000 for 1 / 2 / 3+ kW. The page asks the household to confirm with TNPDCL. |
| Campus bus week | `km × (usual mode's factor − bus factor)` per attendee | 0.02 kg/km from a petrol two-wheeler, 0.14 from a car, 0 from bus, cycle, walking or living on campus. |
| Cleanest Hour | `kWh × factor × hourly intensity index` | The hourly index is an illustrative model, not live grid data. |
| Area totals | Latest footprint per home, grouped by the first 3 digits of the PIN code | Groups under 5 homes are hidden. |

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web app<br/>Next.js, installable"]
    AND["Android app<br/>Kotlin, opens TNPDCL pages"]
  end
  subgraph Server["Next.js server"]
    API["Route handlers /api/v1/*<br/>zod validation, JSON-only writes"]
    AUTH["Signed-cookie sessions<br/>Google OpenID Connect"]
    SVC["Services<br/>footprint, bills, proofs, odometer,<br/>rewards, campus, solar, quotes"]
    DOM["Pure logic (unit tested)<br/>CO₂, points, trust weights,<br/>tariff, solar, photo rules"]
    REPO{{"Repository interface"}}
  end
  subgraph Outside["Outside services"]
    AI["Claude<br/>photo checks, coach"]
    PV["PVGIS<br/>sunshine"]
    MET["Open-Meteo<br/>forecast"]
  end
  PG[("Supabase PostgreSQL<br/>RLS on, server only")]
  FS[("Local JSON store<br/>for development")]
  WEB --> API
  AND --> API
  API --> AUTH
  API --> SVC
  SVC --> DOM
  SVC --> REPO
  SVC --> AI
  SVC --> PV
  WEB --> MET
  REPO -- "Supabase keys set" --> PG
  REPO -- "default" --> FS
```

1. **Pages** (`src/app`) are server components that read through services, with small client components for forms and buttons.
2. **Route handlers** (`src/app/api/v1`) check every write with zod and return `{ data }` or `{ error }`.
3. **Services** (`src/services`) hold the use cases and decide who may do what.
4. **Domain logic** (`src/lib/calculations`, `src/lib/campus`, `src/lib/bills`) is plain TypeScript with no outside dependencies, covered by 234 unit tests.
5. **Repository** (`src/lib/store`) is the only place that stores data. A Supabase adapter and a local JSON store share one interface, so the app runs with no setup and switches to PostgreSQL with two environment variables.

**Tables:** `app_users`, `footprint_snapshots`, `task_completions`, `challenges`, `challenge_members`, `vendors`, `bill_proofs`, `task_proofs`, `odometer_readings`, `reward_cards`, `quote_requests`, `quote_messages`, `colleges`, `campus_members`, `campus_events`, `campus_logs`. The schema is in [`supabase/migrations/`](supabase/migrations/).

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Recharts · zod · Supabase (PostgreSQL) · Vitest · Kotlin (Android) · Tesseract.js (bill scanning on the phone) · Claude API.

## Run it locally

Requires Node.js 24 and npm 11.

```bash
git clone https://github.com/bharathvaj125/Life-os.git
cd Life-os
npm ci
cp .env.example .env.local     # on Windows PowerShell: Copy-Item .env.example .env.local
```

Set at least these two in `.env.local`, then start it:

```dotenv
SESSION_SECRET=any-long-random-string
ADMIN_ACCESS_CODE=choose-a-code-for-the-admin-view
```

```bash
npm run dev
```

Open <http://localhost:3000>. With no Supabase settings, data lives in `.data/lifeos.json` and is pre-filled with labelled demo households. Delete `.data/` to start again.

### Settings

| Variable | What it does |
| --- | --- |
| `SESSION_SECRET` | Signs sessions and one-time tickets. Required. |
| `ADMIN_ACCESS_CODE` | The code for the administrator screens. Required. |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Store data in Supabase instead of the local file. The service-role key stays on the server. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turn on **Continue with Google** and college email checks. |
| `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` | Turns on AI photo checks, automatic approval, odometer and gas SMS reading, and the AI coach. Gemini has a free tier; `GEMINI_MODEL` puts another model first. |
| `PUBLIC_SITE_URL` | The site's public address, used for Google's return address (Render sets its own). |
| `LIFEOS_PRIZE_STOCK` | Real prizes per month once a sponsor signs, for example `{"bldc-fan": {"perMonth": 5, "sponsor": "Name"}}`. With nothing set, no real prize can be won. |

### Supabase

1. Create a Supabase project and run every file in [`supabase/migrations/`](supabase/migrations/) in name order in the SQL editor.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
3. Restart. Administrators now see "Supabase connected" in the footer, and `/api/v1/health` reports `"storage": "supabase"`. Sign in to `/admin` and press **Load demo households** if you want sample community data.

Newer columns are optional: if a migration has not been run yet, the app saves without that column instead of failing.

### Google sign-in

1. In Google Cloud, open **Google Auth Platform** and choose **External**. The scopes are only `openid`, `email` and `profile`, which need no Google review.
2. Under **Branding**, add the app's home page and its privacy page (`/privacy`); Google needs both before the app can be published. Then **Audience → Publish app**, so anyone can sign in.
3. Under **Clients**, create a **Web application** client with the redirect URI `https://<your-site>/api/v1/auth/google/callback` (and `http://localhost:3000/api/v1/auth/google/callback` for local use).
4. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and redeploy.

### Deploy to Render

Create a Web Service from the repository (Node, build `npm ci && npm run build`, start `npm run start`) and add the settings above. Render runs one long-lived process, which suits the app. The free plan sleeps when idle and takes about a minute to wake.

### Android app

The app in [`android/`](android/) wraps the website and adds the TNPDCL bill bridge. [`android/README.md`](android/README.md) explains how it works and how to build and sign it; the signed file goes in `public/downloads/lifeos.apk`, which the site's download button serves.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, zero warnings |
| `npm test` | Vitest unit tests |

## Project layout

```text
src/
  app/(public)/         welcome, sign-in, sign-up, how it works, privacy, certificate check
  app/(app)/            signed-in screens, one set per role (household, installer, administrator)
  app/api/v1/           route handlers
  components/           forms, charts, layout, campus, rewards, bills
  features/             task catalogue, official resources, installer catalogue
  lib/
    calculations/       CO₂, points, ranking, tariff, solar, photo rules (tested)
    campus/             campus actions, domain reading, rotating codes
    bills/              TNPDCL PDF reading and file checks, bill scanning
    store/              repository interface, JSON store, Supabase adapter, demo data
    auth/               sessions, Google sign-in
  services/             use cases and permissions
  types/                shared types
android/                Android app (Kotlin)
supabase/migrations/    PostgreSQL schema
tests/                  unit tests
```

## Limitations

We would rather say these plainly than have anyone find them:

- **Calculated savings depend on assumptions.** Appliance and solar savings use stated daily hours and the grid factor, shown beside every result. A photo proves an installation, not how much it is used.
- **The bill baseline is the previous bill period.** Until the seasonal baseline is added, a month-to-month change also includes weather and travel.
- **Bill checks raise the cost of faking, they do not make it impossible.** The PDF file checks stop ordinary edits; a very careful forger could copy them. A scanned bill proves the numbers add up, not that the bill is genuine. Only TNPDCL or a smart meter can confirm that.
- **AI photo checks can be wrong.** That is why high-value claims, look-alike photos and a random 1 in 5 always go to a person, and why Claude can only send a photo back, never take points away.
- **Emission factors and subsidies change.** The grid factor follows CEA FY 2024-25 (newer releases list about 0.675). Subsidy and cost figures are planning figures, labelled in the app.
- **Tamil Nadu only for now.** Bills, tariffs and the weather places cover Tamil Nadu PIN codes. Weather is a city-level forecast.
- **Prizes need sponsors.** No sponsor has signed yet, so scratch cards give points and badges.
- **Email and password accounts are not verified** and there is no password reset, because the app does not send email. Google sign-in gives a verified email. Rate limits are kept in memory, which suits one server process.
- **Scanning an event QR with the phone camera opens the browser,** not the Android app. In the app, students type the 6-digit code.
- **Cleanest Hour uses a modelled hourly curve,** not live grid data.
- Demo households are sample data. They are included in area totals and flagged as demos.

## Roadmap

1. A seasonal bill baseline: the same months last year and the number of residents, so cooler weather or a family trip is not counted as a saving.
2. Sponsor partnerships with PM Surya Ghar registered installers and BLDC fan makers, so prizes go live.
3. More states: add each state's bill format and tariff.
4. Bill confirmation with the electricity company or smart-meter data.
5. Tamil and Hindi screens, and reminder notifications.
6. Event QR codes that open the Android app directly.
7. SQL views for area totals and leaderboards at state scale.
8. Verified email and password reset for email accounts.

## Credits

Data: Central Electricity Authority (CO₂ baseline), European Commission JRC (PVGIS 5.3), TNERC tariff orders, MNRE (PM Surya Ghar), Open-Meteo (forecast), OpenStreetMap and Esri (maps). Mission LiFE is an initiative of the Government of India. LiFE-OS is an independent project and is not an official product of TNPDCL, TEDA, MNRE or any government body.
