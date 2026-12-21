# LiFE-OS Android app

A small Android app around the LiFE-OS website. It adds one thing the website cannot do on its own: getting a
household's **official electricity bill straight from TNPDCL**.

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

The app opens `https://life-os-catalyx.onrender.com` by default. To test against a local server from the emulator:

```
./gradlew assembleDebug -PlifeosUrl=http://10.0.2.2:3000
```
