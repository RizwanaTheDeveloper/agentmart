# Matching property alerts

Signed-in buyers build interests by opening published property details. The server records the city, type and Sale/Rent purpose. A newly published property matches those interests, or an explicitly saved preferred city/type/budget. A buyer gets one in-app alert per property. Drafts, withdrawals and repeat publication do not create duplicate alerts.

Settings ? Notifications ? New property recommendations controls both the in-app category and server push delivery. Opening an alert opens that property.

## Running it

- Deploy the updated listings/seller API and buyer app. Views from before this feature was installed are not available; new views start building history.
- Storage is additive and initialized on the first alert/view/publication request. For managed migrations, apply backend/scripts/sql/listing-alerts.sql to the listings database.
- Build a new Android/iOS app: expo-notifications is a native dependency. Expo Go and the web app use the in-app inbox only.
- Use the EAS project selected in frontend/app.config.js. Configure that project's FCM v1 credentials for Android and APNs credentials for iOS. The Android Firebase configuration must match the application package.
- If Expo enhanced push security is enabled, set EXPO_ACCESS_TOKEN on the listings server. Never expose this in an EXPO_PUBLIC_ variable.
- Buyers must allow OS notification permission. Denied permission does not prevent in-app alerts.
- The Node server checks queued jobs every 30 seconds while running, with retries and Expo delivery receipt checks. Push tokens are bound to a valid buyer session; revoked/expired sessions and disabled recommendations cannot receive queued pushes. Keep the listings service running for timely retries.
- Web browser push notifications are not included.

## Verification

Run node --test --test-isolation=none tests/buyer-api.test.mjs from backend/. Tests use isolated SQLite storage and mocked Expo calls; they send no real notifications.

On a phone with a new build, sign in as a buyer, allow notifications, open a Plot in Vijayawada, and close the app. Publish a different available Plot in Vijayawada from a seller account. Confirm one phone notification, tap it to open the property, and check the same alert in Notifications. Publish a House or a property in another city and confirm it does not match that history. Disable recommendations and confirm delivery stops.

Actual FCM/APNs delivery must be verified on a configured device. Local tests and export do not verify production push credentials.