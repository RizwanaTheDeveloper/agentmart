# Open and run in Visual Studio Code

Seller Studio and the buyer app run as one AgentMart Expo app. Use `npm run dev` from the root or `frontend/`. It starts the seller service and displays one Expo QR code. Scan it in Expo Go, or press `w` for the browser.

Open `AgentMart-Seller.code-workspace`. Expand **frontend**, then **seller** or **buyer** in the Explorer.

| Folder | What it contains |
| --- | --- |
| `backend/src/seller-api/` | The one API server: buyer routes, seller workspace, research, PostgreSQL adapter |
| `backend/src/seller-api/render-schema.sql` | Seller/buyer workspace tables (PostgreSQL) |
| `frontend/buyer/src/app/(tabs)/` | Discover, Saved, Compare and Drafts screens |
| `frontend/buyer/src/app/property/[id].tsx` | Property details and enquiry draft form |
| `frontend/buyer/src/components.tsx` | Shared native UI components |
| `frontend/buyer/src/theme.ts` | Responsive layout and colors |
| `frontend/buyer/src/state.tsx` | Device-local saved data |
| `frontend/buyer/src/data/` | Fictional sample listings |
| `frontend/buyer/reference/` | Earlier web prototype, excluded from the active build |

From the root terminal run `npm run seller` for http://127.0.0.1:5173, `npm run buyer` for Expo, or `npm run buyer:web` for its browser preview. Stop with Ctrl+C. For Expo on a phone, use Expo Go supporting SDK 58 and the same Wi-Fi network as the computer.

**Terminal > Run Task** contains Seller and Buyer commands. F5 starts seller debugging in Edge. Ctrl+Shift+B builds the seller. The Buyer export task bundles Android, iOS and web.

On a new computer run `npm run install:all` and follow `backend/README.md` for local database setup. Android needs Android Studio; iOS needs a Mac with Xcode. Seller document keys live in the ignored `backend/.env` file.
