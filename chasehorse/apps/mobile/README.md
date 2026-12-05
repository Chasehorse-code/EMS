# ChaseHorse app (Android, iOS)

One app for everyone. It replaced the separate Chasehorse Loc driver app.

- **Website inside the app.** Public pages, sign-in and every role's portal are the live website
  (`EXPO_PUBLIC_WEB_URL`, default https://ems-eta-nine.vercel.app) in a WebView, so the app always
  matches the website. The website talks to the app through `src/utils/nativeApp.ts` (website side).
- **Driver mode.** "I'm a driver" on the sign-in page, or any trip link (`/l/<token>`), opens the
  native Driver mode: 4-digit check, start, background location every 5–10 minutes, Sync now,
  Finish unlocked near delivery, POD photo with place and time, offline queue, Start next trip.
- **On-field leads.** After sign-in the app reads the phone's location, finds the person's task
  (`loc_my_tasks`) and tracks a task in progress in the background (`loc_my_task_link`) until it is
  submitted or cancelled on the website (the server ends the link, trigger `trg_loc_end_for_task`).

## Run and check
```bash
npm install
npx expo start --port 8082
npm run typecheck && npm test
```

## Android build on Windows
OneDrive locks Gradle files: copy the folder to `C:\b\mobile` first, then `npm ci`,
`npx expo prebuild -p android`, and `gradlew assembleRelease` in `android/`.

Never put a database password or a Supabase secret/service-role key in the app.
