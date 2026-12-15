# Third-party APIs used by AgentMart

No key values are stored in this file. Keys live in `backend/.env` and `frontend/.env`, which git ignores.

## EC (e-Encumbrance) page

| | |
|---|---|
| Page | `/ec` ([ec.tsx](frontend/buyer/src/app/ec.tsx)) |
| API | **LegiScore**, `https://legiscore.in/api/v1` |
| Flow | App calls its own backend at `/ec/...`. The backend calls LegiScore. |
| Key | `LEGISCORE_API_KEY` in `backend/.env`. It stays on the server. |
| Limit | `EC_DAILY_LIMIT` searches per buyer per day (default 10). Each search costs a LegiScore credit. |
| Code | [ec.controller.ts](backend/src/modules/ec/ec.controller.ts), [legiscore.ts](backend/src/lib/legiscore.ts) |

## Discover tab

No third-party API and no key. It calls the AgentMart server at `/api/buyer/listings`, which reads the seller-published properties from the local database. The address is `EXPO_PUBLIC_API_URL`, or the seller server on port 5173 in development.

## AgentMart Assistant (chatbot)

The buyer app and Seller Studio call `POST /api/buyer/chat`. The code-based engine in [chatbot.ts](backend/src/lib/chatbot.ts) matches keywords, searches published listings and answers app questions from its buyer and seller FAQ lists. It uses no AI model, external AI service or API key. Add or change answers in `botBuyerFaqs` and `botSellerFaqs`.

Telugu and Hindi live in [chatbot-lang.ts](backend/src/lib/chatbot-lang.ts): word lists that turn Telugu or Hindi (native script or typed in English letters, such as "50 lakh se kam ghar") into the words the parser understands, place names in both scripts (add a city to `botPlaceNames`), every reply, and the FAQ answers in `botFaqAnswers`. A message in Telugu or Hindi script is answered in that language; English text is answered in the language the app sends as `lang`. The translations are machine-assisted and should be reviewed by a native speaker.

In Seller Studio, tapping a listing card opens the seller's own listing in Properties. Another seller's listing opens on the buyer property page: inside the AgentMart app, Seller Studio sends `agentmart:open-property:<id>` to the app, which opens `/property/<id>`. When Seller Studio is opened directly in a browser, set `NEXT_PUBLIC_BUYER_APP_URL` (the buyer web app address) to open the page in a new tab; without it those cards cannot be tapped.

## Active, no key needed

| Service | Used for |
|---|---|
| OpenStreetMap Overpass (`overpass-api.de` plus 4 backups) | Nearby landmarks |
| OpenStreetMap map-data API (`api.openstreetmap.org`) | Landmarks backup, from the server |
| Photon by Komoot (`photon.komoot.io`) | Landmarks backup search |
| Esri World Street Map (`server.arcgisonline.com`) | Landmarks map background |
| OpenStreetMap tiles (`tile.openstreetmap.org`) | CRDA master-plan map and buyer-tools map |
| APCRDA GIS (`gis.apcrda.org`) | Plot boundaries, master plan, CRDA plot number lookup |
| Leaflet (`unpkg.com`) | Map library in the master-plan page |
| Google Fonts | Fonts |
| Google Maps links (`google.com/maps`) | Open a landmark in Maps or Street View. A link, not an API call. |
| Google Maps embed (`google.com/maps/embed`) | "Google Maps colours (beta)" view, web only. Unofficial. |

## Active, needs a key or credentials

| Service | Setting | Used for |
|---|---|---|
| LegiScore | `LEGISCORE_API_KEY` | EC lookups |
| Google sign-in | `GOOGLE_CLIENT_IDS`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google login |
| Render | `DATABASE_URL`, `JWT_*_SECRET` | Hosted Postgres and the account API |

## Coded, off until a key is added

| Service | Setting | Used for |
|---|---|---|
| Google Map Tiles API | `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (`frontend/.env`) | Google map background on the landmarks map |
| Google Places API | `GOOGLE_PLACES_API_KEY` (`backend/.env`) | Extra landmarks on the server |

## Links only (no data pulled)

`registration.ec.ap.gov.in`, `registration.ap.gov.in`, `rera.ap.gov.in`, `meebhoomi.ap.gov.in`, `crda.ap.gov.in`, `1acre.in`.

## Not used


RealEstateAPI.com (US property data). `REAL_ESTATE_API_KEY` appears in `backend/.env` only as a commented-out line. No code reads it.

## Map tile provider setting

`EXPO_PUBLIC_TILE_URL` (`frontend/.env`) replaces the default Esri tile address. Use `{z}`, `{x}` and `{y}` in the URL. Check any provider's terms before a public launch.
