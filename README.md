# LiFE-OS

**A zero-friction sustainability companion for Mission LiFE.** LiFE-OS turns a household's electricity bill into a carbon footprint, rupee-relevant saving suggestions, a rooftop solar estimate and shared community goals, with area-level views for GEDA administrators that never expose a single household.

## Live app

**<https://life-os-catalyx.onrender.com>** (hosted on Render with a Supabase database). It runs on a free plan that sleeps when idle, so the first load can take about a minute.

Open the welcome screen and press a demo card to try each role without signing up: **Anika Trivedi** and **Rohan Parmar** (households), **Sunrise Solar** (installer). The administrator screens need an access code, which is kept private.

Built for **HackCult '26**, problem statement **HC26-GEDA01: Development of an Interactive "Mission LiFE" Citizen Engagement Application** (Gujarat Energy Development Agency).

> **Honest status.** Every feature below is implemented and runs end to end with persistent data. A few inputs are *planning assumptions* rather than audited figures (emission factors, solar subsidy, the Cleanest Hour intensity curve). They are stored in one place each, shown to the user beside every result, and listed under [Limitations](#limitations).

## What it does

| Brief requirement | What you get | Where |
| --- | --- | --- |
| **Personalised footprint tracker** | One-minute onboarding from last month's units, a baseline, monthly history and trend, travel and LPG add-ons, and a visible calculation | `/onboarding`, `/footprint`, `/dashboard` |
| **Behavioural nudges and micro-tasks** | Rule-based suggestions from the user's own bills and the time of day (evening-peak alert, usage rise, AC season), plus daily, weekly and one-time tasks. Some tasks only open at certain hours (midday tasks 10 AM to 3 PM India time) and the AC task switches itself off on a cool day. Both rules are enforced on the server | `/actions` |
| **Gamification and social impact** | Points, streaks, levels, local and Gujarat-wide challenges with shared targets, opt-in leaderboards | `/community` |
| **Actionable resource hub** | Rooftop solar estimator with ranges, assumptions and today's local sunshine; step-by-step path to apply; links to official bodies; a vendor directory where installers list themselves, an administrator approves each listing, and a verify-before-you-pay checklist points to the official lists | `/resources`, `/vendors`, `/installer` |
| **State administrators** | Server-protected area view with small-group suppression, a map, and review of vendor listing requests and photo proofs | `/admin`, `/admin/vendors`, `/admin/proofs` |
| **Photo proof for big actions** | Swapping bulbs, buying a 5-star appliance and installing rooftop solar cannot be ticked. The household sends a photo (shrunk in the browser, location data dropped), an administrator approves or rejects it, the points are awarded on approval and the photo is deleted straight after either way. Approved households get a "Verified citizen" badge on the leaderboard | `/actions`, `/admin/proofs`, `/community` |
| **Map view** | OpenStreetMap map of installer listings (with the citizen's own area) and of participating areas for administrators. Areas below the privacy threshold stay grey with no numbers. Positions come from the PIN code, so they show a city area, not a street address | `/vendors`, `/admin` |
| **Interactive day view and playground** | A Sun Arc on the dashboard draws the solar hours (10 AM to 3 PM) and the evening peak (6 to 10 PM), the same windows the task rules enforce; point at a part of it to read what it means. "Try a change" lets a household slide an AC setpoint, geyser time or standby switch-off and see a month of units, carbon and rupees, using the action catalogue's own assumptions (only for equipment the home has) | `/dashboard` |
| **Shareable impact card** | A picture of the household's own points, avoided carbon and streak, drawn in the browser, first name only, nothing uploaded, shared or saved on request | `/dashboard` |
| **Animated emblem** | The LiFE-OS emblem (leaf, solar home, turbine, sun, plug) is one SVG drawing: the sun follows India time, the turbine turns, the panel catches light. Motion respects reduced-motion settings | all pages |
| **Vendor map and quote requests** | Search by PIN code or place, or use your location; results are sorted by distance. Real public bodies (the four electricity companies, GEDA) and companies are listed with a source link. Registered installers can take a quote request and reply in a private conversation; an administrator records when an installer was found on an official list, and citizens see that badge with the date | `/vendors`, `/quotes`, `/installer/requests`, `/admin/vendors` |
| **Roof measuring** | Find your house on satellite imagery (Esri), click the roof corners, and the area fills the solar estimate. It is an outline the person draws, not automatic detection | `/resources` |
| **Extra: Cleanest Hour day planner** | The household picks the appliances it really runs (nothing is pre-filled), sets start, end, hours and days a week, and places each on a 24-hour ribbon of the grid's modelled carbon. It shows per-appliance cost at an editable Gujarat slab tariff, and daily, monthly and yearly CO2 saved by moving to the cleanest slot. Rupee savings appear only if the meter has time-of-day rates, because an ordinary Gujarat home meter bills every hour the same | `/schedule` |
| **Game deck** | Rank ring that fills to the next level, a streak flame with a seven-day strip and 3, 7, 14 and 30-day badges, today's points against a goal of 80 (a goal, not a limit), and a list of claimable tasks. Claiming plays confetti, a floating +points and a rank-up screen; all of it stops under reduced motion | `/actions`, `/dashboard` |
| **Extra: live weather** | Today's forecast (Open-Meteo, no key) drives the AC and drying nudges and the solar insight | `/dashboard`, `/actions`, `/resources` |
| **Roles** | Three kinds of sign-in, each with its own screens and menu: households (8 screens), solar installers (overview, local demand, listing, get verified) and GEDA administrators (overview, areas, challenges, vendor review, photo review). Nobody sees screens meant for another role | `/`, `/register` |
| **Personalised to the home** | Registration asks for the home and the equipment it has (ACs, geyser, EV, rooftop solar and more). Tips, daily tasks, the footprint form and Cleanest Hour then cover only what applies | `/register`, `/profile` |
| **Welcome screen with demo accounts** | Sign in with email and password, or open a demo household, installer or administrator in one click | `/` |
| **Evidence-weighted leaderboards** | A ranking score counts approved photos, things the app saw happen and scanned bills in full, and unchecked tick-box habits for a quarter (a half once the bill is scanned). A district board ranks districts by average score per household, and needs three opted-in households before a district is ranked. A people board filters by area, district or statewide and shows each result's backed and self-reported points. Smart-meter confirmation is planned and shown as such | `/community` |
| **Guidance** | A short guided tour, plain-language tooltips for terms like kWh and kWp, and rough everyday comparisons for avoided emissions | all pages |
| **Extra: bill scanner (OCR)** | Photo or PDF of an electricity bill is read on the user's device, never uploaded. The meter readings must add up to the billed units, the same bill cannot be used by two accounts, and a scanned month gets a badge | `/footprint` |
| **Extra: bill-based savings bonus** | Units that fall 5% or more against last month earn bonus points, measured from the bills | `/footprint` |
| **Extra: installable** | Web app manifest and service worker, so it installs on a phone like an app | all pages |

### Screens

| Dashboard | Community | Resource hub |
| --- | --- | --- |
| ![Dashboard](docs/pitch/img/dashboard.png) | ![Community](docs/pitch/img/community.png) | ![Resource hub](docs/pitch/img/resources.png) |

Pitch deck: [`docs/LiFE-OS-pitch-deck.pdf`](docs/LiFE-OS-pitch-deck.pdf) · Demo script and submission checklist: [`docs/SUBMISSION.md`](docs/SUBMISSION.md)

### What makes it different

- **Rupees, not just kilograms.** Savings in ₹ use the household's *own* bill amount and units. We never guess a tariff.
- **Explainable by design.** Each nudge states why it fired and how the saving was estimated. Each task lists its assumption.
- **Fair by construction.** One reward per task per day, week or lifetime, enforced by a database unique key, plus a daily points ceiling.
- **Privacy first.** Leaderboards are opt-in. Admins see only areas with at least 5 households, grouped by the first 3 PIN digits.
- **Distinctive civic aesthetics.** Rejects generic AI templates in favour of an editorial, warm design system (*Vedic Solar & Heritage Botanical*).

### Design Identity — *Vedic Solar & Heritage Botanical*

* **Typography Pairing:**
  * **Headings:** Playfair Display — distinguished editorial serif conveying civic dignity and climate journalism elegance.
  * **Body & Inputs:** Plus Jakarta Sans — ultra-legible modern humanist sans for tables, cards, and forms.
  * **Metrics & Units:** JetBrains Mono — crisp tabular alignment for kWh, kg CO₂e, and ₹.
* **Color Palette:**
  * **Heritage Pine (#0B2519):** Authoritative forest emerald symbolizing nature and conservation.
  * **Surya Amber (#D97724):** Warm terracotta gold honoring Indian solar energy and PM Surya Ghar.
  * **Alabaster Linen (#FBF8F3):** Warm paper-like canvas with a subtle organic dot grid texture.

### Two-Person Team Roles

* **Person 1 (Backend, Database, Calculations & Security):**
  * Core domain calculation modules in src/lib/calculations/ (grid-factor CO₂ footprint, solar feasibility, weather, gamification idempotency, bill-based savings, circadian schedule, and k-anonymity).
  * Next.js Route Handlers (src/app/api/v1/**), Zod validation, and CSRF protection.
  * Dual-mode persistence: in-memory/JSON local demo repository (.data/lifeos.json) and Supabase PostgreSQL with RLS.
  * HMAC-SHA256 signed cookie sessions and security boundaries.
* **Person 2 (Frontend Architecture, UI/UX, Interactions & Integration):**
  * All user-facing pages, responsive shells, and navigation with live IST grid phase pill.
  * Citizen onboarding with real-time carbon baseline computation preview.
  * Interactive footprint forms, month-over-month trend cards, and Recharts area visualizations.
  * Task completion buttons with optimistic feedback, streak meters, and points ledger.
  * 24-hour Cleanest Hour interactive circadian load-shifter.
  * PM Surya Ghar rooftop solar feasibility estimator with subsidy and payback modeling.
  * Community challenges and podium honor roll leaderboard.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js App Router pages<br/>React + Tailwind + Recharts"]
  end
  subgraph Server["Next.js server (Render)"]
    API["Route handlers /api/v1/*<br/>zod validation, JSON-only writes"]
    SVC["Services<br/>profile, footprint, actions, community, admin"]
    DOM["Pure domain logic<br/>lib/calculations: footprint, nudges,<br/>gamification, solar, schedule, aggregate"]
    AUTH["Signed-cookie sessions<br/>HMAC, httpOnly, SameSite=Lax"]
    REPO{{"Repository interface"}}
  end
  subgraph Storage
    PG[("Supabase PostgreSQL<br/>RLS on, service-role only")]
    FS[("Local JSON demo store<br/>.data/lifeos.json")]
  end
  UI -- "fetch + server components" --> API
  UI -- "server components" --> SVC
  API --> AUTH
  API --> SVC
  SVC --> DOM
  SVC --> REPO
  REPO -- "SUPABASE_SERVICE_ROLE_KEY set" --> PG
  REPO -- "default" --> FS
```

**Layers**

1. **Pages** (`src/app`) are server components that read through services, with small client components for forms and buttons.
2. **Route handlers** (`src/app/api/v1`) validate every write with zod, require `application/json` (a CSRF guard on top of SameSite cookies), and return `{ data }` or `{ error }`.
3. **Services** (`src/services`) hold use-case logic and authorisation (who may do what).
4. **Domain** (`src/lib/calculations`) is pure, dependency-free TypeScript covered by unit tests.
5. **Repository** (`src/lib/store`) is the only persistence boundary. A Supabase PostgreSQL adapter and a local JSON store implement the same interface, so the app runs with zero setup and switches to Postgres by setting two environment variables.

### Completing a task (the fairness-critical path)

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as POST /api/v1/tasks/:id/complete
  participant S as actions service
  participant D as gamification.evaluateCompletion
  participant DB as Repository
  B->>R: click "I did this"
  R->>R: verify signed session cookie
  R->>S: completeTask(user, taskId)
  S->>DB: list this user's completions
  S->>D: dedupe key and date
  D-->>S: ok(points, impactKg) or reason
  S->>DB: addCompletion (unique user_id + dedupe_key)
  DB-->>S: created or duplicate
  S-->>R: 201, or 409 with the reason
  R-->>B: JSON, UI refreshes server data
```

The client never sends points. A second simultaneous request is rejected by the unique constraint, not just by the check above it.

## Database schema

Defined in [`supabase/migrations/20261103000000_init.sql`](supabase/migrations/20261103000000_init.sql).

```mermaid
erDiagram
  app_users ||--o{ footprint_snapshots : has
  app_users ||--o{ task_completions : earns
  app_users ||--o{ challenge_members : joins
  challenges ||--o{ challenge_members : has
  app_users {
    text id PK
    text display_name
    text pincode
    int household_size
    bool leaderboard_opt_in
    bool is_demo
  }
  footprint_snapshots {
    text id PK
    text user_id FK
    text period "YYYY-MM, unique with user_id"
    numeric electricity_kwh
    numeric bill_amount_inr
    numeric total_kg
    text factor_version
  }
  task_completions {
    text id PK
    text user_id FK
    text task_id
    text dedupe_key "unique with user_id"
    date completed_on
    int points
    numeric impact_kg
  }
  challenges {
    text id PK
    text region_prefix
    text metric "kg_avoided or actions"
    numeric target
    date starts_on
    date ends_on
  }
  challenge_members {
    text challenge_id PK
    text user_id PK
  }
```

Row level security is enabled on every table with **no** public policy. The browser's publishable key can read and write nothing; only the server, holding the service-role key, touches data, and authorisation is enforced in the service layer.

## How the numbers are calculated

| Output | Formula | Source and caveat |
| --- | --- | --- |
| Footprint | `kWh × grid factor + km × vehicle factor + cylinders × LPG factor` | Factors in [`emission-factors.ts`](src/lib/calculations/emission-factors.ts), versioned and stored on every snapshot. The grid factor (0.71 kg/kWh) matches CEA's published national average for FY 2024-25. Newer CEA releases list a lower FY 2025-26 value (about 0.675), so refresh it before official use. |
| Rupee savings | `kWh saved × (bill amount ÷ units)` | The household's own rate. Omitted when no bill amount was entered. |
| Solar size | `min(roof area × usable fraction ÷ 10 m² per kWp, annual use ÷ yield)` | Shade lowers the usable fraction. Yield 1300–1600 kWh/kWp/yr gives a low–high range. |
| Solar payback | `net cost ÷ yearly saving`, low to high | Subsidy follows PM Surya Ghar as last known and is **flagged unverified** in the UI. |
| Solar today | `kWp × forecast radiation (kWh/m²) × 0.75` | Radiation from Open-Meteo at city level; 0.75 is a performance ratio. A planning estimate. |
| Scanned bill check | `(present reading − previous reading) × multiplier = billed units`, within 1 unit | Proves the bill is internally consistent, not that it is genuine: only the distribution company can confirm that. OCR often misreads characters, so the parser keeps several candidates per number and picks the combination that adds up. |
| Points | `10 × kg CO₂ saved` | One rule for every action, at home and on campus. Honor logs count at 25%, capped at 20 points a day ([`carbon-points.ts`](src/lib/calculations/carbon-points.ts)). |
| Bill savings | `(previous kWh − this kWh) × grid factor × 10` points, for a drop of 5% to 50% | Measured against the previous bill period, once per period. Drops under 5% are normal variation; over 50% (a vacant home or a typing error) earn nothing. Strongest when the bill is the official TNPDCL PDF. |
| Campus bus week | `km × (usual mode's factor − bus factor)` per attendee | Only the change counts: 0.02 kg/km from a petrol two-wheeler, 0.14 from a car, nothing for students who already come by bus, cycle or on foot. The usual mode is asked when a student joins. |
| Cleanest Hour | `kWh × factor × hourly intensity index` | The index is an **illustrative model**, not live grid data. |
| Area totals | Latest snapshot per household, grouped by 3-digit PIN prefix | Groups under 5 households are suppressed. |

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Recharts · zod · Supabase (PostgreSQL) · Vitest.

## Run it locally

Requires Node.js 24 and npm 11.

```bash
git clone https://github.com/bharathvaj125/Life-os.git
cd Life-os
npm ci
cp .env.example .env.local     # on Windows PowerShell: Copy-Item .env.example .env.local
```

Edit `.env.local` and set at least:

```dotenv
SESSION_SECRET=any-long-random-string
ADMIN_ACCESS_CODE=choose-a-code-for-the-admin-view
```

```bash
npm run dev
```

Open <http://localhost:3000>. With no Supabase variables set, data lives in `.data/lifeos.json` and is pre-filled with 18 clearly labelled **demo households** so the leaderboard, challenges and admin view are not empty. Delete `.data/` to reset.

### Switch to Supabase

1. Create a Supabase project and run the files in [`supabase/migrations/`](supabase/migrations/) in order in the SQL editor (`init`, `vendors`, `accounts`, `roles_equipment`, then `bill_proofs`).
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server-only) in `.env.local` or the host's environment settings.
3. Restart. The footer now reads "Supabase storage". Sign in to `/admin` and press **Load demo households** if you want sample community data.

### Sign in with Google (optional)

1. In Google Cloud Console, open **APIs & Services → OAuth consent screen**, choose **External**, and fill in the app name and your email. The scopes are only `openid`, `email` and `profile`, which need no Google review. Press **Publish app** so anyone can sign in (in "Testing" only listed test users can).
2. **Credentials → Create credentials → OAuth client ID → Web application.** Add the authorised redirect URI `https://life-os-catalyx.onrender.com/api/v1/auth/google/callback` (and `http://localhost:3000/api/v1/auth/google/callback` for local use).
3. Put the client ID and secret in the host's environment as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then redeploy. The **Continue with Google** button appears on the welcome and sign-up screens.

How it works: the server runs the OpenID Connect code flow with PKCE, checks the ID token's issuer, audience, expiry and nonce, and only accepts verified emails. A Google email that already has a LiFE-OS account signs in to it; a new one goes to sign-up with the email filled in and no password. Google does not allow its sign-in inside an app's WebView, so the Android app (0.3.0 and newer) opens it in the phone's browser, which hands a one-time, 3-minute ticket back to the app through `lifeos://google-signin`.

### AI photo checks and the AI coach (optional)

Set `ANTHROPIC_API_KEY`. Claude (`claude-opus-5-5`, with server-side fallback) then looks at each proof photo first. The rules are in [`photo-policy.ts`](src/lib/calculations/photo-policy.ts):

| Photo | What happens |
| --- | --- |
| The exact same file was sent before | Refused at once (SHA-256 of the photo, kept after the photo is deleted) |
| Looks like an earlier photo (resized or re-saved) | Never approved automatically; a person decides, with a "looks like a photo sent before" warning (64-bit difference hash) |
| Claude is sure it is wrong, or it is a photo of a screen | Sent back at once with the reason |
| Claude says it matches, with confidence 0.8 or more, not reused | Approved automatically, unless it is a high-value claim (300 kg CO₂ a year or more, such as rooftop solar or a solar water heater; an odometer jump over 1,000 km) or one of the 1 in 5 picked at random for a person to check |
| Anything else | Waits for an administrator, with Claude's notes beside it |

With no key set, every photo waits for a person. For odometers Claude reads the km and compares it with the number typed. The Footprint page gets an **AI energy coach** card that writes 3 to 5 tips from the home's own bills and the calculator's ranked cuts (no name, address or PIN is sent). Run the migration `supabase/migrations/20261222200000_ai_photo_checks.sql` to keep Claude's notes; without it photos are saved without them.

### Campus module

Colleges, departments and hostels compete on the same CO₂ rule as households (`/campus`). Run `supabase/migrations/20261223100000_campus.sql`; until then the Campus page shows sample colleges only.

- **Joining a college.** A coordinator registers the college with its AISHE code and official website. The server reads the site to find the email domain (it ignores look-alikes such as `bootstrap@4.6.1` in script links and refuses public mail such as Gmail) and the college proves it owns the domain with a DNS TXT record `lifeos-verify=<token>` or an address published on its own site. Students join with a mailbox on that domain confirmed through Google sign-in (`/api/v1/auth/google?purpose=campus`, which keeps the account they are signed in to); colleges without student mail let the coordinator approve each student. Membership lasts one academic season (from 1 June), so alumni drop off.
- **Three ways to log.** Suggested missions (switch-off patrol, bus-and-cycle week, hostel energy battle, e-waste drive, rooftop survey) run as events with a rotating 6-digit QR code that changes every 30 seconds. Measured actions (km, kWh) go to the coordinator with a photo; the same photo twice is refused and look-alikes are flagged. Small habits are honor logs: 25% weight, 20 points a day at most, friends can second them, and 1 in 8 is spot-checked (photo within 48 hours, or that week's honor points are wiped).
- **Boards.** Students, departments, hostels, and colleges by verified kg per active student (a college needs 5 active students to be ranked). A student can link their family home; only savings made after linking count, and a home counts once per college.
- **For the college.** The coordinator console (`/campus/console`) runs events, reviews photos and spot-checks, approves members, and exports a CSV for green audits and NAAC Criterion VII. Students get a certificate with a QR code that anyone can check at `/certificate/<token>`.

### Deploy to Render

Create a Web Service from the repository (Node, build `npm ci && npm run build`, start `npm run start`) and set `SESSION_SECRET`, `ADMIN_ACCESS_CODE`, `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Render runs one long-lived process, which suits the app. The free plan sleeps when idle and takes about a minute to wake.

Vercel also works with Supabase, but without Supabase variables its serverless functions each get their own temporary storage, so the JSON store cannot be shared there.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, zero warnings |
| `npm test` | Vitest unit tests for the domain logic |

## Project layout

```text
src/
  app/(public)/         welcome and sign-in, registration, how it works
  app/(app)/            signed-in screens inside the shell (top bar and bottom menu), one set per role
  app/api/v1/           route handlers
  components/           forms, charts, layout, ui primitives
  features/             task catalogue, official resource list
  lib/
    calculations/       pure domain logic (tested)
    store/              Repository interface, JSON store, Supabase adapter, seed
    auth/               signed-cookie sessions, admin check
  services/             use cases and authorisation
  types/                shared types
supabase/migrations/    PostgreSQL schema
tests/                  unit tests
```

## Scalability notes

- Domain logic is stateless and pure, so the app scales horizontally on serverless.
- Writes are idempotent at the database (`unique(user_id, dedupe_key)`, `unique(user_id, period)`).
- Indexes cover per-user history and region grouping.
- Today the admin view and leaderboard read full tables. At state scale these should become SQL views or materialised aggregates (`GROUP BY left(pincode,3) HAVING count(*) >= 5`) refreshed on a schedule, and leaderboards should use a ranked, paginated query.

## Limitations

- **Emission factors are indicative.** Update `EMISSION_FACTORS` from the current CEA release before any official use.
- **Solar subsidy and cost figures are assumptions**, labelled unverified in the app. Confirm on the PM Surya Ghar portal.
- **Cleanest Hour is modelled**, not live grid data, and shows rupee effects only when the user supplies a peak surcharge.
- **Most tasks are self-reported.** Fairness comes from once-per-window rewards and from an evidence-weighted leaderboard score (unchecked tick-boxes count for a quarter). There is no daily points limit. The three high-impact one-time tasks need a photo that a person approves. That is a person looking at a picture, not proof the appliance is real.
- **Time windows use the server clock in India time**, and the AC rule uses a city-level forecast. If no weather service answers, the AC rule steps aside instead of blocking anyone. The bill-based savings bonus is stronger, but the units are still typed in by the household, so it is not audited.
- **Accounts are email and password.** Emails are not verified and there is no password reset, because the app does not send email. Sign-in and registration attempts are rate limited in memory, which suits one server process. Demo accounts are shared sandboxes: the demo administrator is view only, and demo households and installers cannot be edited.
- **Vendor listings are reviewed by an administrator, not audited.** Empanelment claims are self-declared and the page tells citizens to verify them on the official lists. Sample listings are labelled as samples.
- **Weather is a city-level forecast** for Gujarat PIN codes, not a measurement at the user's roof. The service is free and has no uptime guarantee, so pages work without it.
- **Trust tiers are evidence-based, not self-declared.** A household is bill-scanned only while a scanned bill still matches its saved units. Nobody holds the smart-meter tier, because it is not built. The first three sample households of each area stand in for bill-scanned ones. Months below 20 kWh per person are flagged as unusually low, not rejected.
- **The bill scanner knows the common Gujarat label wording** (consumer, service or contract account number; present, past, previous, opening or closing reading; reading difference; MF or meter constant; decimals) but only from published descriptions, not from a bank of real bills. When it cannot read a field the user types it. **The bill scanner proves consistency, not authenticity.** Readings that add up and a unique consumer number stop sloppy edits and double use, but a determined person could invent a consistent bill. Confirming with the distribution company or a smart meter is the next step. The scan runs in the browser, so the server trusts the numbers only after checking them again. Sample bills (consumer numbers starting 00000) can be scanned by any account so everyone can try the feature.
- **No satellite roof tracing or AI assistant** is implemented. The maps use OpenStreetMap tiles, so they need an internet connection.
- Demo households are sample data and are included in admin totals, flagged as demo.

## Roadmap

1. Supabase Auth (verified email or phone OTP, password reset) replacing the app's own accounts, with per-user RLS policies.
2. Confirming scanned bills with the distribution company or smart meter data (the OCR scan and review step are built).
3. Roof outline on the map with PVGIS yield for the chosen location.
4. DISCOM tariff slabs and time-of-day rules from official GERC orders, with an effective-date audit trail.
5. Hourly grid intensity from a published series to replace the illustrative Cleanest Hour curve.
6. Aggregate views as SQL materialised views, Gujarati and Hindi interfaces, and push reminder notifications.
7. Vendor listings imported from the official empanelment lists.

## Licence and credits

Created for HackCult '26. Mission LiFE is an initiative of the Government of India; LiFE-OS is an independent hackathon project and is not an official GEDA product.
