# LiFE-OS Android app

A small Android app around the LiFE-OS website. It adds one thing the website cannot do on its own: getting a
household's **official electricity bill straight from TNPDCL**.

## TNPDCL services inside the app

The Footprint page lists TNPDCL's own pages (from the Payment and Billing menus of tnpdcl.org). In the app each one
opens inside the app; in a browser it opens in a new tab.

| Page | Address | What it is for |
|---|---|---|
| Quick Pay | `https://www.tnebnet.org/qwp/qpay` | Pay with only the service number; download the bill |
| Bill PDF (e-Invoice) | `https://www.tnebnet.org/awp/einvoice` | Download the bill PDF |
| Bill status | `https://www.tnebltd.gov.in/BillStatus/billstatus.xhtml` | Latest bill amount and due date (needs the registered mobile) |
| Payment receipts | `https://www.tnebnet.org/awp/ereceipt` | Receipts for bills paid online |
| My TNPDCL account | `https://www.tnebnet.org/awp/login` | Log in, pay, past bills and payments |

- When a page sends a PDF, the app asks: **Check in LiFE-OS** (the bill check below) or **Save to phone**
  (Downloads › LiFE-OS on Android 10+, a "save as" screen on older phones). Receipts are always saved to the phone.
- On Quick Pay and the account page, the bank or payment-gateway pages TNPDCL sends you to may open. Their address
  is shown in the top bar, and UPI links open the phone's UPI app. Bills and forms are only taken from TNPDCL's
  own pages.

## How the official bill works

1. On the Footprint page, the household taps **Get my bill from TNPDCL**.
2. The app opens TNPDCL Quickpay (`https://www.tnebnet.org/qwp/qpay`) inside the app. Only TNPDCL's own https
   sites can load there, and the address is shown at the top. Any other link is blocked.
3. The household types its service connection number and the CAPTCHA and downloads the bill. The app never fills
   in or reads the form.
4. The app catches the PDF TNPDCL sends, keeps it in memory only, and hands it to the LiFE-OS page.
5. The page uploads it to `POST /api/v1/bills/official`. The **server** reads the PDF and checks it:
   - it is a TNPDCL bill (name and GST number), and the readings, dates, month and amount are consistent;
   - the file was made by TNPDCL's PDF engine, saved once, never modified, and made in the last 30 minutes;
   - the date TNPDCL prints in the bill matches the file's own date;
   - the same connection's bill for that month is not already linked to another account.
6. The month is saved with an **Official TNPDCL bill** badge. Two-month bills are saved as their monthly
   equivalent. A bill whose meter was not read (for example "Door lock") is saved but cannot earn a savings bonus.

The PDF itself is not stored, only the numbers, the last four digits of the connection and a fingerprint of the file.

## Honest limits

- Quickpay asks for the connection number and a CAPTCHA, not an OTP, so a genuine bill does not prove the person
  owns the connection. One connection's bill can be linked to one account only.
- A modified copy of this app could hand over a file that did not come from TNPDCL. The server's file checks
  still apply. Google Play Integrity, which proves the request came from the real app, is the next step.
- If TNPDCL sends the bill only after a form POST and the app cannot fetch it again, the app says so; the
  household can save the PDF and upload it on the Footprint page instead.
- Android only. iPhone and laptop users can upload the TNPDCL PDF on the Footprint page.

## Build

Needs Android Studio (it brings the Android SDK) and a JDK from 17 to 22. Gradle 8.9 does not run on Java 23 or newer, so if Studio says "Gradle JVM version 25 is incompatible", pick **Use JVM 21**.

1. Android Studio → **Open** → this `android` folder. Let it sync; it downloads Gradle 8.9 and the Android plugin.
2. Run on a phone or emulator: **Run ▶ app**.

From a terminal (Windows): set `JAVA_HOME` to a JDK 17–21, then `gradlew.bat assembleDebug`. The app file is `app/build/outputs/apk/debug/app-debug.apk`.

### Release build (the one people download)

The signing key lives outside the repository, in `%USERPROFILE%\.lifeos-signing\` (`lifeos-release.jks` and
`keystore.properties`). **Back that folder up.** Every future update must be signed with the same key, or phones
will refuse to update.

1. Raise `versionCode` and `versionName` in `app/build.gradle.kts`.
2. `gradlew.bat assembleRelease` (JDK 17–21).
3. Copy `app/build/outputs/apk/release/app-release.apk` to `public/downloads/lifeos.apk` and update
   `APP_VERSION` / `APP_SIZE` in `src/components/shell/app-download.tsx`. Deploy the website.

A phone with the old debug build must uninstall it once before installing the release build (different key).

The app opens `https://life-os-catalyx.onrender.com` by default. To test against a local server from the emulator:

```
./gradlew assembleDebug -PlifeosUrl=http://10.0.2.2:3000
```
