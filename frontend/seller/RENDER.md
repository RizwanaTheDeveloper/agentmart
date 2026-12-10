# Deploy Seller Studio on Render

This deployment runs the seller interface with Next.js and PostgreSQL. It uses the
existing Nest account API for seller email/password login and accepts the APK's
access token at `/api/app-session`. It does not require ChatGPT platform sign-in.

## Upload the changes

The prepared checkout is `outputs/render-seller-source` in the AgentMart workspace,
on branch `deploy/render-seller`. From PowerShell in that checkout, run:

```powershell
git add render-seller.yaml frontend/seller
git commit -m "Deploy Seller Studio on Render with AgentMart login"
git push -u origin deploy/render-seller
```

Push using your GitHub account with write access to
`RizwanaTheDeveloper/Agent_Mart_Customer`. The connected GitHub integration in this
session has read-only access, so it cannot push them for you. Preserve the repository
layout: the seller imports shared handlers from `backend/` and `frontend/shared/`.

## Create the service

1. In the Render account that owns AgentMart, choose **New → Blueprint**.
2. Connect `RizwanaTheDeveloper/Agent_Mart_Customer`, branch `deploy/render-seller`.
3. Set the Blueprint path to `render-seller.yaml`.
4. Set `DATABASE_URL` to the existing AgentMart database's **Internal Database URL**.
   The Blueprint uses Oregon, matching the database's external hostname currently
   configured locally. If the database is elsewhere, use its actual region instead.
5. Render generates `SESSION_SECRET` and `DOCUMENT_KEY`. Keep their values stable;
   replacing `DOCUMENT_KEY` makes existing encrypted documents unreadable.
6. Review the new `agentmart-seller` service and deploy the Blueprint.

The Blueprint creates only a seller web service; it does not manage, recreate or
delete your existing database or backend. The free service is for testing and can
sleep when idle. Render's free PostgreSQL expiry still applies independently.

For manual **New → Web Service** setup, use:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root Directory | Leave empty (repository root) |
| Build Command | `cd frontend/seller && npm ci --include=dev && npm run build:render` |
| Start Command | `cd frontend/seller && npm run start:render` |
| Health Check Path | `/api/health` |
| Region | Same region as your existing database |

Copy the environment variable names and non-secret values from `render-seller.yaml`.
Use separate random secrets for `SESSION_SECRET` and `DOCUMENT_KEY`; the latter
must be a base64-encoded 32-byte key. The Blueprint generates correctly sized keys.

## Data and verification

Startup creates the new `seller_*` and `buyer_*` workspace tables if missing. The
schema is additive and does not replace the Nest account tables. It does not import
records from the previous private deployment. Documents are encrypted by
the existing workspace handler before their bytes are stored in Postgres, so they
survive service restarts without a Render disk or an external object bucket.

Open the new service URL. `/api/health` must return `{"status":"ok"}`. Sign in
with an existing **seller** account from the AgentMart app. Check property creation,
publication and private document upload/download before inviting users.

Local verification passed the production build, TypeScript, lint of new files, a
browser sign-in check, and HTTP checks against an isolated PostgreSQL instance.
The account API was mocked for those tests; they do not establish live Render
connectivity. Existing seller code still has full-project lint errors.

## Connect the APK

In the Expo project's **preview** environment, set:

```text
EXPO_PUBLIC_SELLER_URL=https://YOUR-NEW-SELLER-SERVICE.onrender.com
EXPO_PUBLIC_API_URL=https://YOUR-NEW-SELLER-SERVICE.onrender.com
EXPO_PUBLIC_AUTH_API_URL=https://agent-mart-customer1.onrender.com/api/v1
```

The seller website uses server-side `AUTH_API_URL`; the mobile app uses
`EXPO_PUBLIC_AUTH_API_URL`. Do not put database URLs or signing/encryption secrets
in public Expo variables. Rebuild with `npx.cmd eas-cli@latest build --platform android
--profile apk`, then install that new APK. Existing APKs retain their compiled URLs.
