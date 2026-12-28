# Buyer plans and coins

## How access works

| Situation | Result |
|---|---|
| 1st and 2nd property a buyer opens | Free, and stays unlocked for that buyer |
| Opening the same property again | No charge, not counted again |
| 3rd property, no active plan | Paywall: choose a plan, or unlock with coins |
| Active plan | Every property opens |
| Plan expired | Plan-only properties lock again; free and coin unlocks stay |

- Every buyer gets 20 coins once. Buyers who registered before this release get them the next time they sign in or open a billing screen.
- One unlock costs 10 coins by default (change it on the admin page). Coins are spent only when the buyer taps **Unlock**.
- Coins cannot be bought. They come from the welcome grant and admin credits.
- A renewal or plan change starts when the current plan ends.
- Plans are one-time payments. Nothing renews automatically.

**Locked until unlocked:** description, highlights, amenities, detailed facts, contact number, enquiries and chat, original documents and site visits, and the plot's government records.

**Still public:** title, price, size, location and map position, photos and video, survey and plot number, seller name, masked phone number, and the facts the search filters use.

## Code

| Part | File |
|---|---|
| Wallet, access, payments, tables | `backend/src/lib/billing.ts` |
| Billing, webhook and admin endpoints | `backend/src/routes/billing.ts` |
| Access checks on existing endpoints | `backend/src/routes/buyer.ts` |
| SQL migration | `backend/scripts/sql/billing.sql` |
| Buyer screens | `frontend/buyer/src/` (`Paywall`, `PlanCards`, `BillingSummaryCard`, `RazorpayCheckout`, `app/(tabs)/subscription`, `app/(tabs)/wallet`) |
| Admin page | `frontend/seller/app/admin/` (served at `/admin`) |

## Database

Tables: `buyer_wallets`, `buyer_coin_transactions`, `buyer_property_access`, `subscription_plans`, `buyer_subscriptions`, `buyer_payments`, `billing_settings`, `billing_audit`.

The server creates them on first use. To create them ahead of a release, run `backend/scripts/sql/billing.sql` on the database (`npm run backend:setup` includes it locally). The migration only adds tables.

User IDs refer to `buyer_users.id`. There are no foreign keys to users or listings, so that payment records survive account deletion and older listings can be referenced. Amounts are in paise; times are milliseconds since 1970.

## API

All paths start with `/api/buyer/`. Buyer endpoints need `Authorization: Bearer <buyer session token>`.

| Method and path | Purpose |
|---|---|
| `GET billing/summary` | Coins, free views, plan status, plans on sale |
| `GET billing/wallet` | Summary plus coin history, earned and spent |
| `GET billing/payments` | The buyer's payments |
| `POST billing/orders` `{planId}` | Create a Razorpay order at the server's price |
| `POST billing/verify` `{orderId, paymentId, signature}` | Verify and activate. `202` means not confirmed yet |
| `POST billing/failed` `{orderId, reason}` | Note a failed payment in history |
| `GET properties/:id` | Full details. Uses a free view if needed. `402` with `code: "paywall"` when locked |
| `POST properties/:id/unlock` | Unlock with coins. Safe to repeat |
| `POST razorpay/webhook` | Called by Razorpay; authenticated by `X-Razorpay-Signature` |

`contact`, `enquiries` (POST), `properties/:id/documents`, `properties/:id/document-requests`, `property-interest` and `register/land|report|verify-seller` answer `402` for a locked property.

Admin endpoints need `X-Admin-Key`:

| Method and path | Purpose |
|---|---|
| `GET admin/overview` | Totals, revenue, access statistics |
| `GET admin/buyers?q=&offset=` | Buyers with coins and plan status |
| `GET admin/buyers/:id` | One buyer's plans, coins, payments, properties |
| `POST admin/coins` `{userId, amount, reason, actor, requestId}` | Credit or debit, once per `requestId` |
| `GET admin/payments` | Latest 200 payments |
| `GET admin/plans`, `PUT admin/plans/:id` | Manage price, duration, benefits, visibility |
| `PUT admin/settings` `{unlockCost, actor}` | Coins per unlock |
| `GET admin/audit` | Admin changes |

## Environment variables (seller server)

| Name | Needed for | Value |
|---|---|---|
| `RAZORPAY_KEY_ID` | Payments | From Razorpay Dashboard → API Keys |
| `RAZORPAY_KEY_SECRET` | Payments | Same place; keep secret |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook | A long random value you also enter in Razorpay |
| `ADMIN_API_KEY` | `/admin` | At least 32 random characters |
| `PAYWALL_ENABLED` | Optional | `false` turns access limits off |

The app needs no new variables. Never put the secrets in an `EXPO_PUBLIC_` variable.

Locally, add them to `frontend/seller/.env.local`.

## Deploy

1. In Razorpay, start in **Test mode** and create API keys.
2. Set the variables above on the Render seller service.
3. In Razorpay → Webhooks add `https://<seller-host>/api/buyer/razorpay/webhook` with your webhook secret, and select `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.
4. Deploy the seller service, then build and release the buyer app.
5. Make a test payment on web and on an Android phone, including UPI. Check the plan appears once and the webhook shows as delivered.
6. Switch to live keys and a live webhook.

**Release order matters.** As soon as the server is deployed, installed app versions stop receiving the locked details, and they have no paywall screen. Release the new app at the same time, or set `PAYWALL_ENABLED=false` until buyers have updated.

**Play Store and App Store.** Both stores generally require their own billing for digital access sold inside an app. Check the current rules for India before submitting a build with Razorpay checkout.

## Refunds

A full refund made in Razorpay ends the plan it paid for, through the webhook. Partial refunds change nothing; adjust coins on the admin page if needed.

## Tests

`npm run backend:test` runs on SQLite. To run the billing tests on PostgreSQL, set `TEST_DATABASE_URL` to an **empty, disposable** UTF-8 database and run `node --test tests/billing.test.mjs` in `backend/`.

Not covered by automated tests: a real Razorpay payment, and the native checkout on a phone.

## Known limits

- A buyer who deletes their account and registers again gets new free views and coins. So does someone who uses another email.
- Locked photos and video are not restricted; only the details listed above are.
