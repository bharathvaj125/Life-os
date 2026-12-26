<div align="center">

<img src="public/icons/icon-192.png" alt="LiFE-OS logo" width="88" />

# LiFE-OS

### Proof-backed climate action for Indian homes and campuses

**Measure** a home's carbon from its official bills · **check** every saving against evidence · **reward** only real cuts, at **10 points per kg of CO₂**

[**Open the live app**](https://life-os-catalyx.onrender.com) · [Android app](https://life-os-catalyx.onrender.com/downloads/lifeos.apk) · [Why it matters](#why-this-matters) · [How it works](#how-it-works) · [Methodology](#methodology) · [Run it locally](#run-it-locally)

![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript)
![Tests](https://img.shields.io/badge/tests-288%20passing-2e7d32)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase)
![Android](https://img.shields.io/badge/Android-app-3ddc84?logo=android)
![Mission LiFE](https://img.shields.io/badge/Mission-LiFE-f59e0b)

</div>

---

> [!NOTE]
> **Try it in 30 seconds.** Open the [live app](https://life-os-catalyx.onrender.com) and press a demo card on the welcome screen: **Kavya Raman** or **Arun Kumar** (Tamil Nadu homes), **Harika Reddy** (an Andhra Pradesh home on a smart meter), or **Sunrise Solar** (installer). Demo accounts use sample data and are labelled as demos everywhere. The server is on a free plan, so the first load after a quiet spell can take about a minute. For a guided five-minute tour, see [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

## At a glance

| | |
| --- | --- |
| **What it is** | A web app and an Android app that turn a household's electricity bill, gas refills and travel into a measured carbon footprint, then guide, check and reward the changes that cut it. |
| **Who it is for** | Households (Tamil Nadu and Andhra Pradesh first), college students and coordinators, rooftop solar installers, and local administrators. |
| **The one rule** | Every action is converted to kilograms of CO₂ with published factors. Points are always `10 × kg`. A point means the same thing in a Madurai flat and a Chennai hostel. |
| **What makes it different** | **Nothing important is typed.** Units come from the official TNPDCL bill PDF or the DISCOM's own page, gas from the refill SMS, kilometres from an odometer photo. **Evidence decides how much a saving counts.** |
| **Status** | Live since November 2026. 288 unit tests. Runs with no setup on a local JSON store, or on Supabase PostgreSQL in production. |

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screens/home.jpg" alt="Home screen: this month's footprint, Green Rating, streak, scratch cards and today's three steps" width="100%" /><br /><b>Home</b>: footprint, rating and today's three steps</td>
    <td align="center" width="50%"><img src="docs/screens/footprint.jpg" alt="Footprint screen with three tabs: 1. Bill, 2. Gas SMS, 3. Travel, and the official TNPDCL bill card" width="100%" /><br /><b>Footprint</b>: bill, gas SMS and travel in three tabs</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/cuts.jpg" alt="The home's biggest carbon cuts, ranked by kg of CO₂ a year with rupee savings and upfront cost" width="100%" /><br /><b>Biggest cuts</b>: ranked by kg CO₂, with real ₹</td>
    <td align="center"><img src="docs/screens/goals.jpg" alt="Personal goals with progress read from the home's own bills and actions" width="100%" /><br /><b>Goals</b>: progress from the home's own data</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/rewards.jpg" alt="Rewards: green points from checked carbon cuts, scratch cards and the Green Home certificate" width="100%" /><br /><b>Rewards</b>: points only for checked cuts</td>
    <td align="center"><img src="docs/screens/community.jpg" alt="Community challenges across Tamil Nadu with shared goals" width="100%" /><br /><b>Community</b>: shared goals and fair boards</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/solar.jpg" alt="Rooftop solar planner for a Tamil Nadu home" width="100%" /><br /><b>Rooftop solar</b>: roof, subsidy and payback</td>
    <td align="center"><img src="docs/screens/campus.jpg" alt="Campus screen: join a verified college, events with a rotating QR code" width="100%" /><br /><b>Campus</b>: verified colleges and QR check-in</td>
  </tr>
</table>

## Contents

1. [Why this matters](#why-this-matters)
2. [Our approach](#our-approach)
3. [How it works](#how-it-works)
4. [Features](#features)
5. [Methodology](#methodology)
6. [What one home can cut](#what-one-home-can-cut)
7. [Trust and anti-fraud](#trust-and-anti-fraud)
8. [AI, used carefully](#ai-used-carefully)
9. [Privacy and security](#privacy-and-security)
10. [Architecture](#architecture)
11. [Run it locally](#run-it-locally)
12. [Quality](#quality)
13. [Limitations](#limitations)
14. [Roadmap](#roadmap)
15. [Team](#team)
16. [References](#references)

## Why this matters

India has committed to **net zero by 2070** and to cutting the emissions intensity of its economy by **45% by 2030** from 2005 levels. Its updated climate pledge (NDC, 2022) names a mass movement for **LiFE, Lifestyle for Environment**, as a key to getting there [[1]](#references). Power plants and policy carry most of that load, but a large and fast-growing share is decided inside homes.

**The home is where demand is growing.**

- Homes use about **25% of India's electricity** (FY 2024-25), and their use grows about **6% a year** [[2]](#references).
- **Fans, coolers and air conditioners take about 40%** of household electricity in a 2024 survey of 4,321 homes across 20 states [[3]](#references).
- India's overall **cooling demand is projected to grow about 8 times** between 2017-18 and 2037-38 [[4]](#references).

**Behaviour change is a real lever, not a slogan.**

- The IEA estimates that LiFE-aligned choices could cut **more than 2 billion tonnes of CO₂ a year by 2030**, about a fifth of the reductions the world needs by then, and save consumers **about USD 440 billion** [[5]](#references).
- UNEP's estimate, cited by the UN in India: if one billion of the world's eight billion people adopt greener daily habits, global emissions could fall by **about 20%** [[6]](#references).
- Evidence from 80,000+ households shows that **feedback on real meter data cuts use by about 2%**, and the effect is repeatable across utilities [[7]](#references). Feedback works when it is based on *measured* use.

**Intent is there. Follow-through is not.**

- PM Surya Ghar has brought rooftop solar to **about 75 lakh homes** against a target of **1 crore by March 2027** [[8]](#references). Families want solar and efficient appliances, but stall on the right size, the real cost after subsidy, and which installer to trust.
- India has **4.33 crore students in higher education** [[9]](#references): tomorrow's bill-payers and the easiest group to organise, with no shared way to count what they save.

### The gap we close

| Problem today | What it causes | How LiFE-OS answers it |
| --- | --- | --- |
| **Claims, not cuts.** Habit and carbon apps reward whatever a user ticks. | Points inflate, leaderboards mean nothing, and no sponsor can fund real prizes against them. | Savings are **measured from official bills** and **checked against evidence**. A tick-box counts at most 25%. |
| **No common measure.** A bill shows units and rupees; a campus drive shows a photo. | Effort in a home, a hostel and a college cannot be compared or added up. | **One unit: kg of CO₂**, with published factors, and **one rule: 10 points per kg**. |
| **Intent that stalls.** Families do not know what to do first, or what it really costs. | Big cuts such as solar and BLDC fans are put off for years. | A **ranked plan for each home**: kg cut, rupees saved on the real TNPDCL slabs, and upfront cost, plus a solar planner and installer quotes. |

## Our approach

Six principles shaped every screen and every line of the server.

1. **Measure, do not ask.** Units come from the bill, gas from the refill SMS, km from the odometer. People are never asked to type the numbers their footprint is built on.
2. **Evidence decides the weight.** We keep two questions apart: *did it happen?* and *how big is the saving?* An official bill counts in full; a habit nobody can photograph counts at 25%.
3. **One unit, one rule.** Every action becomes kg of CO₂. Points are always `10 × kg`, at home and on campus.
4. **Reward only what is paid for.** A real prize exists only when a sponsor has stocked it, and only cards earned by a checked cut can hold one. Nobody is promised a prize nobody is paying for.
5. **Private by default.** Bills are read and thrown away. Names, addresses and PIN codes never reach the AI. Leaderboards are opt-in, and small areas are hidden.
6. **Honest about limits.** Every estimate shows its assumption, and the [Limitations](#limitations) section says plainly what the app cannot prove.

## How it works

```mermaid
flowchart LR
  A["Sign up<br/>Google or email"] --> B["Your home<br/>PIN, people, roof, equipment"]
  B --> C["Electricity bill<br/>TNPDCL PDF or DISCOM page"]
  C --> D["Gas refill SMS<br/>found in the inbox"]
  D --> E["Footprint<br/>kg CO₂ a month"]
  E --> F["Personal plan<br/>biggest cuts first"]
  F --> G["Act and prove<br/>photo, odometer, next bill"]
  G --> H["Rewards<br/>points, scratch cards,<br/>Green Rating"]
  H -. "next bill measures the cut" .-> C
```

1. **Set up in three steps.** After sign-up the app asks for the electricity bill, then the gas refill SMS, then shows the footprint those answers produce. Each step can be skipped; a reminder stays until it is done.
2. **See where the carbon comes from.** Electricity, cooking gas and travel, per month and per person, with the working behind every number.
3. **Get a plan for this home.** Changes ranked by kg of CO₂ a year, with the rupees the bill would really drop by and the upfront cost. Only equipment the home owns is shown. An AI coach turns this into a short personal plan.
4. **Act, and prove it.** Daily and weekly actions picked for the appliances the home owns, tied to the hour of day and the weather. Every action is proved with the live camera: one photo, or a **before and after pair** of the same spot where one photo cannot show the change (a socket switched off, a bulb or fan swapped). Travel is proved with odometer photos; the real test is the next bill.
5. **Get rewarded for checked cuts.** Green points, scratch cards that can hold sponsored prizes, streaks, levels, and a weekly **Green Rating** that works like a contest rating.

### The evidence ladder

| Evidence | What is checked | How the saving is found | Counts |
| --- | --- | --- | --- |
| **Official TNPDCL bill PDF** | Units billed, read on the server; file checks catch edited PDFs; one connection per account | Measured: fall in units against the previous bill × grid factor | **In full**, earns the bill-savings bonus |
| **Andhra Pradesh DISCOM page** (APCPDCL, APSPDCL, APEPDCL) | The page is opened in the app from the DISCOM's own site; rules and AI must agree on the units | Measured, from the units on the page | **In full** for the footprint; no bonus (page text is not a signed file) |
| **Gas refill SMS** (Indane, HP Gas, Bharat Gas) | Booking number counts once across all accounts; refills at least 14 days apart; last 120 days only | Measured: cylinders × 42.3 kg | **In full** |
| **Odometer photo** | Live camera only; the AI reads the km; jumps over 1,000 km go to a person | Measured: km × vehicle factor | **In full** |
| **Before and after photos** (LED, BLDC fan, standby off, geyser off) | Live camera only; two photos of the same spot, joined by the app; the AI checks both halves show the change | Calculated: power saved × stated hours × grid factor | **In full** (upgrades: first year, once) |
| **Appliance photo** (5-star label, AC at 24–26 °C, laundry on the line) | Live camera only; the thing is there; time-of-day tasks only in their hours | Calculated: power saved × stated hours × grid factor | **In full** |
| **Solar water heater or rooftop solar photo** | The system is installed | Calculated from PVGIS sunshine for that roof | **In full**, always checked by a person |
| **Campus event check-in** | A 6-digit code that changes every 30 seconds | Calculated from the event and the student's usual travel | **In full** |
| **Honor log** (a habit nobody can photograph) | Friends second it; random spot-checks ask for a photo | Calculated | **25%**, at most 20 points a day, never wins prizes |

## Features

<details open>
<summary><b>For households</b></summary>

- **Easy to find your way.** Five tabs at the bottom: **Home, Footprint, Actions, Solar** and **More**. Goals, rewards, Cleanest Hour, community, campus, installers, quotes and the home profile are one tap away in More.
- **Short sign-up, then a guided setup.** Sign-up asks only for the account, the home and its equipment. Setup then takes the bill, the gas SMS and shows the footprint, in that order. Each step can be skipped, with a reminder banner until done.
- **One place to add data.** The footprint page has three tabs, **1. Bill**, **2. Gas SMS** and **3. Travel**, each with three short steps and a tick once it is added.
- **Official bills, nothing typed.** In Tamil Nadu the Android app opens TNPDCL's **e-Invoice** (any month since October 2023) and **Quick Pay** pages inside the app and sends the bill PDF straight in. On the web the household uploads the PDF. In Andhra Pradesh the app opens the DISCOM's bill or smart-meter page and sends the page for checking.
- **Gas from the refill SMS.** On Android, **Find my gas SMS** picks refill messages from the inbox (last 4 months) and shows them first; nothing is sent until the household taps Add. An SMS can also be shared or pasted. Every home can add one: a checked refill marks the home as cooking with LPG, so gas tips and the gas footprint follow.
- **Footprint and history.** Monthly electricity, gas and travel, per person, with trends and a bill history that shows units, rupees and CO₂ saved since the first bill.
- **Biggest cuts for this home.** Ranked by kg of CO₂ a year, with real rupee savings on the TNERC slabs (zero while the home is inside its free units) and upfront cost.
- **AI energy coach.** A short plan built from the home's own figures. Every kg and rupee comes from the calculator, never from the model.
- **Daily actions and nudges.** Tied to solar hours (10 AM to 3 PM), the evening peak (6 to 10 PM) and today's weather. The server enforces the time windows.
- **Proof photos and odometer readings,** checked as described in [AI, used carefully](#ai-used-carefully).
- **Rewards.** Green points, scratch cards, prize vouchers with a code, streaks, levels from Sprout to Forest, and a Green Home certificate.
- **Green Rating.** A weekly rating that starts at 1500 and moves like a contest rating: beating higher-rated homes moves you up more.
- **Personal goals.** Fewer units, a lower bill, a daily habit, a higher rating or rooftop solar, with progress read from the home's own data and next steps sized by the same calculator.
- **Rooftop solar planner.** Draw the roof on a satellite map; get PVGIS sunshine for that spot, the TNERC slabs with Tamil Nadu's free units, PM Surya Ghar and the state top-up, payback over a range, and installer quotes.
- **Cleanest Hour planner.** Place the appliances the home really runs on a 24-hour ribbon and see what moving them out of the evening peak does.
- **Installers and quotes.** Installers by PIN code or distance, public bodies (TNPDCL, TEDA, PM Surya Ghar) with source links, and private quote conversations. Households see an "official list" badge with the date it was checked.
- **Community.** Shared goals, opt-in leaderboards weighted by evidence, and district boards that need at least 3 opted-in homes.

</details>

<details>
<summary><b>For colleges</b></summary>

- **Verified membership.** A coordinator registers the college with its AISHE code and website. LiFE-OS reads the site to find the college's email domain (skipping look-alikes and public mail such as Gmail). The college proves the domain with a DNS TXT record `lifeos-verify=<token>` or an address on its own site. Students join with that domain through Google sign-in; colleges without student email approve students one by one. Membership lasts one academic season.
- **Three ways to log.** Missions (switch-off patrol, bus-and-cycle week, hostel energy battle, e-waste drive, rooftop survey) run as events with a rotating QR code. Measured actions (km, kWh) go to the coordinator with a photo. Small habits are honor logs: 25% weight, at most 20 points a day, and 1 in 8 is spot-checked within 48 hours.
- **Fair travel savings.** A bus week counts only the change from the student's usual mode: 0.02 kg per km from a petrol two-wheeler, 0.14 from a car, nothing for students who already walk, cycle or take the bus.
- **Fair boards.** Students, departments and hostels inside a college; colleges by checked kg per active student, so a small college can beat a large one. A college needs 5 active students to be ranked.
- **Home and campus together.** A student can link their family home. Only savings after linking count, and each home counts once per college.
- **For the institution.** A coordinator console for events, photo reviews, spot-checks and members, and a CSV export for green and energy audits and NAAC Criterion VII. Students get certificates with a QR code anyone can check.

</details>

<details>
<summary><b>For installers and administrators</b></summary>

- **Installers:** local demand by area (only areas with at least 5 homes), their own listing, a "get verified" step, quote requests with private replies, and prize-voucher redemption.
- **Administrators:** area totals with small groups hidden, a map, shared goals, installer listing review, photo and odometer review, and college approval. Administrator screens need an access code.

</details>

## Methodology

Every formula lives in plain, unit-tested TypeScript under [`src/lib/calculations`](src/lib/calculations).

### Emission factors

| Source of emissions | Factor | Basis |
| --- | --- | --- |
| Grid electricity | **0.71 kg CO₂ per kWh** | CEA CO₂ Baseline Database, national weighted average for FY 2024-25 [[10]](#references) |
| Cooking gas (LPG) | **42.3 kg CO₂ per 14.2 kg cylinder** | About 2.98 kg CO₂ per kg of LPG, IPCC default for LPG combustion [[11]](#references) |
| Petrol car | 0.17 kg CO₂ per km | Average petrol car, per vehicle-km |
| Petrol two-wheeler | 0.05 kg CO₂ per km | Per vehicle-km |
| Bus or metro | 0.03 kg CO₂ per km | Per passenger-km |

The factor set is versioned ([`emission-factors.ts`](src/lib/calculations/emission-factors.ts)) and the version is **stored on every footprint record**, so a new CEA value applies to new months without rewriting old ones.

### Formulas

| Output | Formula | Notes |
| --- | --- | --- |
| **Footprint** | `kWh × 0.71 + km × vehicle factor + cylinders × 42.3` | Two-month TNPDCL bills are saved as their monthly equivalent. DISCOM page units are scaled to 30 days. |
| **Cooking gas a month** | Refills in that month and the two before, ÷ 3 | Smooths the gap between refills. |
| **Points** | `10 × kg CO₂ saved` | One rule for every action ([`carbon-points.ts`](src/lib/calculations/carbon-points.ts)). A habit that helps the grid but cuts no CO₂ earns no points. |
| **Bill-savings bonus** | `(previous kWh − this kWh) × 0.71 × 10` | Only for a drop of **5% to 50%**, once per bill period. Under 5% is normal variation; over 50% is an empty home or an error. |
| **Leaderboard score** | Points × evidence weight | Checked actions 100%; typed bill units 40%; tick-box habits 25% (50% once the home's bill is checked) ([`ranking.ts`](src/lib/calculations/ranking.ts)). |
| **Green Rating** | Elo-style rating over weekly rounds | Starts at 1500. Expected rank from the win chance against every other home; change scaled down as rounds are played ([`rating.ts`](src/lib/calculations/rating.ts)). |
| **Bill in rupees** | TNERC Tariff Order No. 6 of 2025 slabs, two-month billing, free units | [`tn-tariff.ts`](src/lib/calculations/tn-tariff.ts). A planning figure: government support on some slabs can make a real bill a little lower. |
| **Solar size** | `min(roof area × usable share ÷ 10 m² per kWp, yearly use ÷ yield)` | Yield from PVGIS 5.3 for the roof's own location [[12]](#references); shade lowers the usable share. |
| **Solar payback** | `(cost − PM Surya Ghar − Tamil Nadu top-up) ÷ yearly bill saving` | Central subsidy ₹30,000 a kW for the first 2 kW, ₹18,000 for the third, ₹78,000 at most [[13]](#references). |
| **Campus bus week** | `km × (usual mode factor − bus factor)` | Counts only the change from how the student usually travels. |
| **Area totals** | Latest footprint per home, grouped by the first 3 digits of the PIN code | Groups under 5 homes are hidden. |

### Behavioural design, grounded in research

| Technique | Where it is used | Guard rail |
| --- | --- | --- |
| **Feedback on measured use** [[7]](#references) | Footprint, bill history, the next bill as the test of every change | Built on bill units, never on typed estimates |
| **Social comparison** [[7]](#references) | Opt-in boards, district and college boards | Weighted by evidence; small groups hidden |
| **Commitment** | Personal goals with dates and next steps | Progress read from the home's own data |
| **Streaks and levels** | Daily actions, levels from Sprout to Forest | Time windows enforced on the server |
| **Variable rewards** | Scratch cards | Real prizes only on cards from checked cuts, only when a sponsor has stocked them |

## What one home can cut

First-year figures from the app's own calculator, for a Chennai home:

| Change | kg CO₂ a year | Points |
| --- | ---: | ---: |
| Four bulbs to LED | 155 | 1,555 |
| One BLDC ceiling fan | 126 | 1,264 |
| BEE 5-star fridge or AC | 142 | 1,420 |
| Solar water heater | 375 | 3,749 |
| Rooftop solar, 1 kW | 1,061 | 10,607 |

**At scale (simple arithmetic, not a forecast):** the three cheapest changes for a typical home (LEDs, one BLDC fan, standby off at night) add up to about **358 kg of CO₂ a year**. Across **1 lakh homes** that is about **35,800 tonnes a year**, every kilogram of it measured on a bill rather than claimed.

## Trust and anti-fraud

| Attempt | What stops it |
| --- | --- |
| Editing a bill PDF | The server checks the PDF was made by TNPDCL's engine, saved once, never modified, made in the last 30 minutes, and that the printed date matches the file's own date |
| Using someone else's bill | Each connection is linked to one account, stored as a keyed one-way code plus the last 4 digits |
| A fake or reused gas SMS | The booking number counts once across every account; refills must be at least 14 days apart and from the last 120 days; with AI on, the SMS must look like the company's own |
| A reused or downloaded photo | Live camera only; the exact same file is refused (SHA-256); look-alike photos (64-bit difference hash) are never approved automatically |
| An AI-made or edited picture | Files are searched for AI and editing labels before and after upload; a photo of a screen is sent back |
| Farming points | Points are worked out only on the server. Each task window pays once, enforced by a unique database key, so a second request at the same moment is refused by the database itself |
| Spamming habits | Honor logs count 25%, at most 20 points a day, with random spot-checks |
| A fake college | Domain proof by DNS TXT record or an address on the college's own site; public mail domains are refused |

## AI, used carefully

The AI helps people do less typing and helps reviewers do less checking. It is **never the only judge** and **never the source of a number**.

| Task | What the AI does |
| --- | --- |
| Proof photos | Says whether the photo shows the claimed change, with a confidence and a reason |
| Odometer photos | Reads the km so nothing is typed |
| Gas SMS | Reads brand, booking number, date and amount, and judges whether it looks genuine |
| Andhra Pradesh DISCOM pages | Reads units and dates; must agree with the rule-based reader |
| Energy coach | Writes a short plan from the home's figures and the calculator's ranked cuts |

**Guard rails**

- **Structured answers only.** Every call returns JSON checked against a schema; anything else is discarded.
- **No personal data.** The AI never sees a name, address or PIN code. SMS and page text are treated as data, not instructions.
- **People decide the big ones.** High-value claims (300 kg CO₂ a year or more, or an odometer jump over 1,000 km), look-alike photos and a random 1 in 5 always go to a person. The AI can send a photo back, but never takes points away.
- **Numbers come from the calculator.** The coach may not invent a kWh, rupee or subsidy figure.
- **Resilient and optional.** Google Gemini on its free tier (`gemini-3.5-flash-lite`, falling back to `gemini-helium` and `gemini-3.1-flash-lite` when Google is busy) or Claude (`claude-opus-5-5`). With no key set, every photo waits for a person and the rest of the app works as before.

## Privacy and security

- **Bills** are read on the server and thrown away. We keep the numbers, a fingerprint of the file, and the consumer number as a keyed one-way code plus its last 4 digits.
- **Gas SMS:** only the refill date and a one-way code of the booking number are kept.
- **Photos** are deleted once they are decided.
- **Data access:** row level security is on for every table with no public policy. Only the server, holding the service-role key, can read or write.
- **Sessions** are signed, httpOnly cookies. Every write must be JSON, a guard against cross-site forms on top of SameSite cookies. Sign-in, uploads and code entry are rate limited.
- **Google sign-in** uses the OpenID Connect code flow with PKCE and accepts only verified emails. Because Google blocks its sign-in inside app WebViews, the Android app opens it in the phone's browser and receives a one-time, 3-minute ticket back.
- **Visibility:** leaderboards are opt-in; area views show only areas with at least 5 homes. The [privacy page](https://life-os-catalyx.onrender.com/privacy) says what is kept, why, and who else handles it.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web app<br/>Next.js, installable"]
    AND["Android app<br/>Kotlin WebView,<br/>bill and SMS bridge"]
  end
  subgraph Server["Next.js server"]
    API["Route handlers /api/v1/*<br/>zod validation, JSON-only writes"]
    AUTH["Signed-cookie sessions<br/>Google OpenID Connect"]
    SVC["Services<br/>setup, footprint, bills, gas SMS,<br/>proofs, odometer, rewards, rating,<br/>goals, campus, solar, quotes"]
    DOM["Pure logic, unit tested<br/>CO₂, points, trust weights,<br/>tariff, solar, rating, photo rules"]
    REPO{{"Repository interface"}}
  end
  subgraph Outside["Outside services"]
    AI["Gemini or Claude<br/>photos, SMS, coach"]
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

| Layer | Where | What it does |
| --- | --- | --- |
| Pages | `src/app` | Server components that read through services, with small client components for forms |
| Route handlers | `src/app/api/v1` | Validate every write with zod; return `{ data }` or `{ error }` |
| Services | `src/services` | Use cases and permissions: who may do what |
| Domain logic | `src/lib/calculations`, `src/lib/campus`, `src/lib/bills`, `src/lib/lpg` | Plain TypeScript with no outside dependencies |
| Repository | `src/lib/store` | The only place that stores data. Supabase and a local JSON store share one interface, so the app runs with no setup and switches to PostgreSQL with two environment variables |

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · zod 4 · Recharts · Leaflet · pdf.js · Supabase (PostgreSQL) · Vitest · Kotlin (Android) · Google Gemini API / Claude API.

**Schema:** 15 migrations in [`supabase/migrations/`](supabase/migrations/), covering users and homes, footprints, actions, proofs, bills (TNPDCL and DISCOM), odometer readings, rewards and prize vouchers, AI photo checks, quotes and installers, campus, and personal goals.

<details>
<summary><b>Project layout</b></summary>

```text
src/
  app/(public)/         welcome, sign-in, sign-up, how it works, privacy, certificate check
  app/(app)/            signed-in screens: setup, home, footprint, actions, goals, rewards,
                        cleanest hour, community, campus, solar, installer, admin
  app/api/v1/           route handlers
  components/           UI by feature: bills, lpg, odometer, rewards, solar, campus, charts, ui
  features/             task catalogue, equipment, official resources, installer catalogue
  lib/
    calculations/       CO₂, points, ranking, rating, goals, tariff, solar, photo rules (tested)
    bills/              TNPDCL PDF reading and file checks, DISCOM pages, bill scanning
    lpg/                refill SMS reading and checks
    campus/             campus actions, domain reading, rotating codes
    store/              repository interface, JSON store, Supabase adapter, demo data
    auth/               sessions, Google sign-in
  services/             use cases and permissions
android/                Android app (Kotlin)
supabase/migrations/    PostgreSQL schema
tests/                  unit tests
```

</details>

## Run it locally

Requires **Node.js 24** and **npm 11**.

```bash
git clone https://github.com/bharathvaj125/Life-os.git
cd Life-os
npm ci
cp .env.example .env.local     # Windows PowerShell: Copy-Item .env.example .env.local
```

Set these two in `.env.local`, then start:

```dotenv
SESSION_SECRET=any-long-random-string
ADMIN_ACCESS_CODE=choose-a-code-for-the-admin-view
```

```bash
npm run dev
```

Open <http://localhost:3000>. With no Supabase settings, data lives in `.data/lifeos.json`, pre-filled with labelled demo homes. Delete `.data/` to start again.

<details>
<summary><b>All settings</b></summary>

| Variable | What it does |
| --- | --- |
| `SESSION_SECRET` | Signs sessions and one-time tickets. **Required.** |
| `ADMIN_ACCESS_CODE` | The code for the administrator screens. **Required.** |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Store data in Supabase instead of the local file. The service-role key stays on the server. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turn on **Continue with Google** and college email checks. |
| `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` | Turn on AI photo checks, odometer, SMS and DISCOM page reading, and the coach. Gemini has a free tier; `GEMINI_MODEL` puts another model first. Claude is used if both are set. |
| `PUBLIC_SITE_URL` | The site's public address, used for Google's return address (Render sets its own). |
| `LIFEOS_PRIZE_STOCK` | Real prizes per month once a sponsor signs, for example `{"bldc-fan": {"perMonth": 5, "sponsor": "Name"}}`. With nothing set, no real prize can be won. |

</details>

<details>
<summary><b>Supabase</b></summary>

1. Create a Supabase project and run every file in [`supabase/migrations/`](supabase/migrations/) in name order in the SQL editor.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
3. Restart. `/api/v1/health` reports `"storage": "supabase"`. Sign in to `/admin` and press **Load demo households** for sample community data.

Newer columns are optional: if a migration has not been run yet, the app saves without that column instead of failing.

</details>

<details>
<summary><b>Google sign-in</b></summary>

1. In Google Cloud, open **Google Auth Platform** and choose **External**. The scopes are only `openid`, `email` and `profile`, which need no Google review.
2. Under **Branding**, add the home page and the privacy page (`/privacy`). Then **Audience → Publish app**.
3. Under **Clients**, create a **Web application** client with the redirect URI `https://<your-site>/api/v1/auth/google/callback` (and `http://localhost:3000/api/v1/auth/google/callback` for local use).
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and redeploy.

</details>

<details>
<summary><b>Deploy to Render</b></summary>

Create a Web Service from the repository (Node; build `npm ci && npm run build`; start `npm run start`) and add the settings above. Render runs one long-lived process, which suits the app's in-memory caches and rate limits. The free plan sleeps when idle and takes about a minute to wake.

</details>

<details>
<summary><b>Android app</b></summary>

The app in [`android/`](android/) wraps the website and adds what a browser cannot do: opening TNPDCL and DISCOM pages inside the app and handing the bill over, and finding refill SMS in the inbox with the household's permission. [`android/README.md`](android/README.md) explains how it works and how to build and sign it. The signed file goes in `public/downloads/lifeos.apk`, which the site's download button serves.

</details>

## Quality

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit`, strict mode |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm test` | **288 Vitest unit tests** across calculations, bills, SMS, photo rules, campus, AI request shapes and more |

## Limitations

We would rather say these plainly than have anyone find them.

- **Calculated savings depend on assumptions.** Appliance and solar savings use stated daily hours and the grid factor, shown beside every result. A photo proves an installation, not how much it is used.
- **The bill baseline is the previous bill.** Until a seasonal baseline is added, a change between bills also includes weather and travel.
- **Bill checks raise the cost of faking; they do not make it impossible.** The PDF checks stop ordinary edits, but a careful forger could copy them. Only TNPDCL or a smart meter can confirm a bill is genuine.
- **DISCOM pages are checked, not official.** Page text could come from a changed app, so Andhra Pradesh units set the footprint but never earn the bill bonus. Rupee figures use Tamil Nadu's slabs, so they are a rough guide there.
- **AI checks can be wrong.** That is why high-value claims, look-alike photos and a random 1 in 5 always go to a person.
- **Factors and subsidies change.** The grid factor follows CEA FY 2024-25; newer releases list a lower value. Subsidy and cost figures are planning figures, labelled in the app.
- **Prizes need sponsors.** Until one signs, scratch cards give points and badges.
- **Email accounts are not verified** and there is no password reset, because the app does not send email. Google sign-in gives a verified email.
- **Cleanest Hour uses a modelled hourly curve,** not live grid data. Weather is a city-level forecast.
- Demo homes are sample data. They are included in area totals and flagged as demos.

## Roadmap

1. **Seasonal baseline:** compare with the same months last year and the number of residents.
2. **Utility and smart-meter data:** confirm bills directly with the DISCOM as smart meters roll out.
3. **Sponsor partnerships** with PM Surya Ghar registered installers and BLDC fan makers, so prizes go live.
4. **More states:** each state's bill format and tariff.
5. **Tamil, Telugu and Hindi screens,** and reminder notifications.
6. **Event QR codes** that open the Android app directly.
7. **SQL views** for area totals and leaderboards at state scale.
8. **Verified email** and password reset for email accounts.

## Team

**Schrodinger's Squad**

**Lingesh R** (team lead) · **Bharathvaj S** · **Manoj B**

## References

1. Government of India, *India's Updated First Nationally Determined Contribution* (August 2022). UNFCCC NDC Registry: <https://unfccc.int/NDCREG>
2. Bureau of Energy Efficiency, *India Energy Scenario Report 2024-25* (citing CEA provisional data). <https://beeindia.gov.in/sites/default/files/India_Energy_Scenario_Report_2024-25.pdf>
3. CLASP and BEE, *Residential Energy Consumption Patterns and Appliance Ownership in India: Insights from a 2024 Household Survey*. <https://www.clasp.ngo/research/all/residential-appliance-energy-consumption-survey-india/>; reported by Down To Earth: <https://www.downtoearth.org.in/energy/cooling-appliances-now-drive-indias-household-electricity-use>
4. Ministry of Environment, Forest and Climate Change, *India Cooling Action Plan* (2019). UNEP summary: <https://www.unep.org/news-and-stories/story/india-advances-ground-breaking-plan-keep-planet-and-people-cool>
5. International Energy Agency, *A Policy Toolkit for Implementing LiFE* (2023), building on IEA's *LiFE* report. <https://www.iea.org/reports/a-policy-toolkit-for-implementing-life>
6. United Nations in India, *A new lease of LIFE for climate action*. <https://india.un.org/en/node/204008>
7. H. Allcott, "Social Norms and Energy Conservation", *Journal of Public Economics* 95(9–10), 2011, pp. 1082–1095. <https://ceepr.mit.edu/workingpaper/social-norms-and-energy-conservation>; H. Allcott and T. Rogers, "The Short-Run and Long-Run Effects of Behavioral Interventions", *American Economic Review*, 2014.
8. Press Information Bureau, *PM Surya Ghar: Muft Bijli Yojana achieves milestone of over 50 lakh rooftop solar installations* (August 2026): <https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294208>; 75 lakh households reported in December 2026: <https://english.punjabkesari.com/india/pm-surya-ghar-muft-bijli-yojana-crosses-75-lakh-beneficiary-households>
9. Ministry of Education, *All India Survey on Higher Education 2021-22*. <https://aishe.gov.in>
10. Central Electricity Authority, *CO₂ Baseline Database for the Indian Power Sector*. <https://cea.nic.in/cdm-co2-baseline-database/>
11. IPCC, *2006 Guidelines for National Greenhouse Gas Inventories*, Volume 2 (Energy), default CO₂ emission factor for LPG.
12. European Commission Joint Research Centre, *PVGIS 5.3*. <https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en>
13. Ministry of New and Renewable Energy, *PM Surya Ghar: Muft Bijli Yojana*. <https://pmsuryaghar.gov.in>
14. Tamil Nadu Electricity Regulatory Commission, tariff orders. <https://www.tnerc.gov.in>
15. Ministry of Environment, Forest and Climate Change, *Mission LiFE*. <https://missionlife-moefcc.nic.in>

## Credits

**Data:** Central Electricity Authority (CO₂ baseline), European Commission JRC (PVGIS 5.3), TNERC (tariff orders), MNRE (PM Surya Ghar), Open-Meteo (forecast, CC BY 4.0), OpenStreetMap and Esri (maps).

Mission LiFE is an initiative of the Government of India. LiFE-OS is an independent project and is not an official product of TNPDCL, APCPDCL, APSPDCL, APEPDCL, TEDA, MNRE or any government body.
