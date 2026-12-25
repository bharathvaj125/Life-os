# A five-minute walkthrough

This tour shows what LiFE-OS does, in the order a household meets it. Everything here works on the [live app](https://life-os-catalyx.onrender.com) with the demo accounts on the welcome screen. No sign-up is needed.

> [!TIP]
> The server is on a free plan. If it has been quiet for a while, the first page can take about a minute to wake up. After that it is fast.

## Demo accounts

| Card | Who it is | Good for showing |
| --- | --- | --- |
| **Kavya Raman** | A Chennai flat, 4 people, two ACs and a geyser | Bills, biggest cuts, goals, rewards |
| **Arun Kumar** | A Coimbatore house with rooftop solar, an e-scooter, LPG and induction | Gas SMS, solar hours, travel |
| **Harika Reddy** | A Tirupati house on an APSPDCL smart meter | Andhra Pradesh DISCOM pages |
| **Sunrise Solar** | A rooftop solar installer | Local demand, quote requests, vouchers |
| **TEDA administrator** | A district view, read only | Area totals with small areas hidden |

Demo accounts share sample data, are labelled "(demo)" everywhere, and anyone can use them, so what you see may differ a little from these notes.

## 1. Home (Kavya Raman)

Press **Kavya Raman**. The home screen shows:

- **This month's footprint** in kg of CO₂, with the change from last month.
- **Green Rating**, a weekly rating that starts at 1500 and moves like a contest rating.
- **Scratch cards** waiting to be opened. They are earned only by checked savings.
- **Today's three steps**: the bill, one daily action, and cutting the evening peak or planning solar.

The bar at the bottom has five tabs: **Home, Footprint, Actions, Solar** and **More**. Everything else (goals, rewards, Cleanest Hour, community, campus, installers, quotes, the home profile) is in **More**.

## 2. Footprint: measured, not typed

Open **Footprint**. The page has three tabs:

1. **Bill.** In Tamil Nadu the household opens TNPDCL's own page, gets the bill PDF and sends it in. The server reads the units and checks the file for edits. In the Android app this is one tap. Nobody types units.
2. **Gas SMS.** The refill SMS from Indane, HP Gas or Bharat Gas. On Android, **Find my gas SMS** finds them in the inbox, and nothing is sent until the household taps Add. Each booking counts once across all accounts.
3. **Travel.** Two live photos of the odometer give the kilometres for the month.

Scroll down to **Your biggest carbon cuts**. They are ranked by kg of CO₂ a year for this home only, with the real rupee saving on the TNPDCL slabs (zero while the home is inside its free units) and the upfront cost. **Ask the AI coach** turns them into a short plan. Every kg and rupee in it comes from the calculator, not from the AI model.

## 3. Actions: small habits at the right hour

Open **Actions**. Suggestions change with the hour and the weather: shift the washing machine into the solar hours (10 AM to 3 PM), keep heavy loads out of the evening peak (6 to 10 PM). Each one says why it fired.

Proof depends on the action:

- **Appliance changes** (LED, BLDC fan, 5-star label) need a live-camera photo.
- **Habits nobody can photograph** count at 25%, at most 20 points a day, and never win prizes.

## 4. Goals and rewards

Open **More → Goals**. A goal (fewer units, a lower bill, a habit, a higher rating, rooftop solar) tracks itself from the home's own bills and actions and suggests next steps sized by the same calculator.

Open **More → Rewards**. Points are always **10 per kg of CO₂**. The card shows where they came from: bills with fewer units, checked changes, scratch cards.

## 5. Gas SMS and rooftop solar (Arun Kumar)

Sign out and press **Arun Kumar**. On **Footprint → 2. Gas SMS**, paste a refill SMS or, in the Android app, tap **Find my gas SMS**. Refills must be at least 14 days apart and from the last 120 days.

Then open **Solar**. Draw a roof on the satellite map. The planner uses PVGIS sunshine for that spot, the TNERC slabs with Tamil Nadu's free units, the PM Surya Ghar subsidy and the state top-up. It shows payback as a range and links to installers.

## 6. Andhra Pradesh (Harika Reddy)

Press **Harika Reddy** and open **Footprint**. Instead of TNPDCL, the bill tab offers the home's DISCOM (APSPDCL here). The Android app opens the DISCOM's own bill or smart-meter page and sends the page for checking. These units set the footprint but never earn the bill bonus, because a web page is not a signed file.

## 7. Installer and administrator

- **Sunrise Solar** sees demand by area (only areas with at least 5 homes), quote requests with private replies, and prize vouchers to redeem.
- **TEDA administrator** sees area totals and a map, with small groups hidden so no home can be singled out.

## Questions people ask

**Is the data real?**
Accounts people create are real. Demo homes are sample data, labelled as demos and flagged in area totals.

**Where do the numbers come from?**
Grid electricity uses the CEA national factor (0.71 kg CO₂ per kWh, FY 2024-25), and an LPG cylinder is 42.3 kg CO₂. All the factors are in one file and shown in the app. The [README](../README.md#methodology) lists every formula and source.

**How do you stop cheating?**
The evidence decides how much a saving counts: an official bill in full, a habit nobody can photograph at 25%. The server works out every point. A bill connection and a refill booking count once across all accounts, proof photos must come from the live camera, and high-value claims always go to a person. The [README](../README.md#trust-and-anti-fraud) has the full table.

**What does the AI do?**
It reads photos, odometers and SMS layouts the rules do not know, and writes the coach's plan. It never sets a number: kg and rupees always come from the calculator. Names, addresses and PIN codes are never sent to it.

**What can it not prove?**
See [Limitations](../README.md#limitations). For example, a photo proves an installation, not how much it is used.
