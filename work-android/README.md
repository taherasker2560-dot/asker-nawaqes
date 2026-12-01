# تنبيهات الشغل (work-android)

The pharmacy users' small Android app (owner 2026-12-01: «و ليه منخليش السيستم ينطق بطريقه نطق المنبه؟» then «ا»).
A web page can speak only while it is open; this app SAYS a work alert even with the system closed («صور مطلوبة», the month's expiry list).
The system itself stays in Chrome; this app only receives Google's push (Firebase Cloud Messaging), shows the notification and speaks it.
iPhone: no app; the system's own web push rings there (no voice).

## How it is joined to a user
1. In the system (Chrome, signed in as the user), the home shows «📢 التنبيه الناطق» on Android.
2. The tap asks the server for a one-time code (`ar_work_pair_new`, 10 minutes) and opens `askerwork://pair?c=<code>`;
   no app yet = Chrome follows the fallback and downloads `asker-work.apk`.
3. The app gets its Google token and sends `{action:'pair', code, token}` to the function `asker-work`; the server keeps the phone under
   that user (`ar_work_devices`) and hands the app its own key, used when Google gives a new token (`{action:'token'}`).

## What reaches it
Every minute `ar_work_tick()` hands `asker-work` the due alerts with the joined phones of their users; each gets a data message
`{id,title,body,say,tab,view}` (high priority, 6 hours to live). A user with the app does not also get the browser's push for the same alert.

## Google's settings (the one step only the owner can do)
- `work-android/google-services.json`: from the Firebase console, an Android app with the package `com.askerpharmacy.work`. Its values are
  public (every APK carries them). Without it the app builds and says push is not set up.
- The server's sending key (a Firebase service account) is a SECRET: Supabase secret `FCM_SERVICE_ACCOUNT` (the whole JSON), set by the
  owner, never written in the repository or read by an assistant.

## Build and test
`.github/workflows/work-apk.yml`: JUnit, a signed release, and an Android 14 emulator (`ci/smoke.sh`: an alert handed over like a push shows
and is spoken, repeats are ignored, the join link is answered). Published from main to the pre-release `work-build`
(`asker-work.apk` + `asker-work.json`). Every release must raise `versionCode`/`versionName` in `app/build.gradle.kts`.

## Limits
Android only. A sideloaded file (allow installs from the browser; Play Protect may warn). Some phones (Xiaomi and others) hold back pushes of
apps they «optimise»: autostart / no battery limits for this app. The voice uses the media volume.
