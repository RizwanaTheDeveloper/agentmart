# Third-party APIs used by AgentMart

No key values are stored in this file. Keys live in `backend/.env` and `frontend/.env`, which git ignores.

## EC (e-Encumbrance) page

`/ec` ([ec.tsx](frontend/buyer/src/app/ec.tsx)) is a free guide: what details to have ready, then buttons that open the official EC search of IGRS Andhra Pradesh (`registration.ec.ap.gov.in`) and Telangana (`registration.telangana.gov.in`). No API and no key. The paid LegiScore EC API was removed; `LEGISCORE_API_KEY` in `backend/.env` is no longer read and can be deleted.

## Discover tab

No third-party API and no key. It calls the AgentMart server at `/api/buyer/listings`, which reads the seller-published properties from the local database. The address is `EXPO_PUBLIC_API_URL`, or the seller server on port 5173 in development.

## Airaa (chatbot)

The buyer app and Seller Studio call `POST /api/buyer/chat`. Gemini writes every reply, using only the conversation, the place names from the listings and its own general knowledge; no FAQ text or law excerpts are added. When someone asks to find properties, Gemini also returns the search filters (city, locality, type, price, BHK, facing). [chatbot-search.ts](backend/src/lib/chatbot-search.ts) applies them to the published listings, and the matches are shown as cards. The earlier rule-based engine (keyword matching, its own Telugu and Hindi word lists, and the EMI and area calculators) has been removed. Gemini answers in the language the person writes in, and in the app language otherwise.

**AI (required for Airaa).** Every message is answered by an AI model ([chatbot-ai.ts](backend/src/lib/chatbot-ai.ts)). Without a key Airaa says it could not answer right now. The key is set in `frontend/seller/.env.local`, or in the environment of the `agentmart-seller` service on Render, because that server runs `/api/buyer`:

| Key | Service | Cost |
|---|---|---|
| `GEMINI_API_KEY` (tried first) | Google Gemini: `gemini-3.5-flash` for Airaa (`CHAT_GEMINI_MODEL` changes it), `gemini-3.5-flash-lite` for photo checks (`GEMINI_MODEL` changes it) | Free tier with Google's own limits; on it Google may use and review messages to improve its products. The paid tier does not |
| `OPENROUTER_API_KEY` (second) | OpenRouter, `google/gemma-4-31b-it:free` | Free: 50 requests a day, or 1,000 once 10 credits have been bought |
| `HF_TOKEN` (third) | Hugging Face Inference Providers, `google/gemma-4-31B-it` | Paid from Hugging Face credits |

Each address gets 40 AI answers a day (`CHAT_AI_IP_DAILY_LIMIT` changes it; local testing shares one address, so it may need a higher value there) and all users together get `CHAT_AI_DAILY_LIMIT` (default 500). `GEMINI_MODEL`, `OPENROUTER_MODEL` and `HF_MODEL` change the model. The service receives the message, up to six earlier messages and the cities with listings; mobile numbers, Aadhaar numbers, PANs and email addresses are removed first. When someone wants properties, the AI only names the search and the server runs it on the listings, so listings and prices stay real. AI answers are labelled in the chat. If the limit is reached or the service fails, the chat says it could not answer right now.

Both assistants have a mic button for voice typing in English, Telugu and Hindi, with no API key. It uses the speech recognition built into the phone (`expo-speech-recognition`) or browser, which may send the audio to its provider, usually Google or Apple. AgentMart never receives the audio, only the text, and only once the user presses send. The small EN / తె / हि button picks the spoken language. The button is hidden where speech recognition is unavailable, such as Firefox and app builds made before it was added. Inside the phone app, Seller Studio asks the app to listen with `agentmart:voice:` messages ([voice-input.ts](frontend/buyer/src/voice-input.ts) and [its Seller Studio side](frontend/seller/lib/voice-input.ts)).

Each reply has a speaker button that reads it aloud with the phone's (`expo-speech`) or browser's own voices, with no API key. Some browser voices work online, so the browser may send the text to its provider. If the device has no voice for the language, a note says so. Inside the phone app, Seller Studio asks the app to read with `agentmart:speak:` messages ([speak.ts](frontend/buyer/src/speak.ts) and [its Seller Studio side](frontend/seller/lib/speak.ts)).

In Seller Studio, tapping a listing card opens the seller's own listing in Properties. Another seller's listing opens on the buyer property page: inside the AgentMart app, Seller Studio sends `agentmart:open-property:<id>` to the app, which opens `/property/<id>`. When Seller Studio is opened directly in a browser, set `NEXT_PUBLIC_BUYER_APP_URL` (the buyer web app address) to open the page in a new tab; without it those cards cannot be tapped.

## Listing photo and video check

Seller Studio checks listing photos for nudity, violence, abusive content, weapons and drugs ([photo-check.ts](backend/src/lib/photo-check.ts)). It uses the same keys, models and order as the Airaa AI backup above, then OpenAI's Moderation API as the last backup. It is on whenever one of these keys is set and off otherwise.

| Key | Service | Cost |
|---|---|---|
| `OPENAI_API_KEY` (last backup) | OpenAI Moderation, `omni-moderation-latest` | Free; rate limits depend on the OpenAI account's usage tier |

For images OpenAI Moderation judges only sexual content, violence and self-harm. A photo that only it has checked has not been checked for abusive words, weapons or drugs. Airaa does not use this key.

- **When picked:** refused photos are not added and the seller sees why.
- **When saved:** the server checks again, so the app cannot be bypassed. If no AI service answers, the private draft is still saved.
- **When published:** photos that were never checked must pass first. If no AI service answers, publishing is refused until one does.

**Videos** are judged by six still frames from across the clip; the sound and anything between the frames are not checked. The browser checks frames before uploading. Before publishing, the server checks frames that Cloudinary makes from the uploaded video. Without Cloudinary, videos are kept in the server's own storage, where the server cannot make frames: only the browser check applies, and the video is refused if that check cannot run.

Each refusal is recorded in the workspace activity as `photo.rejected` or `video.rejected`. One seller can have 200 images checked a day; a video uses up to 12. Photos are sent to the AI service; on the free Gemini tier Google may use them to improve its products. Profile pictures and private documents are not checked.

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
| Google sign-in | `GOOGLE_CLIENT_IDS`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google login |
| Render | `DATABASE_URL`, `JWT_*_SECRET` | Hosted Postgres and the account API |

## Coded, off until a key is added

| Service | Setting | Used for |
|---|---|---|
| Google Map Tiles API | `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (`frontend/.env`) | Google map background on the landmarks map |
| Google Places API | `GOOGLE_PLACES_API_KEY` (`backend/.env`) | Extra landmarks on the server |
| India Property Register API (paid, ₹0.40 a call) | `INDIAPROPERTYREGISTER_API_KEY` (`frontend/seller/.env.local`, the server that runs `/api/buyer`) | "Government records" on a property (RERA check, government land rate, land record of the listed survey number) and the Bank auctions screen |

### India Property Register

- Sign up at indiapropertyregister.com (₹50 free credit), create a key under Account → API keys, put it in `frontend/seller/.env.local` as `INDIAPROPERTYREGISTER_API_KEY=...` and restart Seller Studio. Without a key, the property card and the Bank auctions menu item stay hidden.
- Prepaid wallet: ₹0.40 per successful call, top-ups from ₹500 + GST. When the wallet is empty, the app shows "Government records are unavailable" and the server log says why.
- Calls go only from the server (`backend/src/lib/property-register.ts`, routes `register/*` in `backend/src/routes/buyer.ts`). Each answer is kept in `seller_records` (kind `register`, workspace `register-cache`): places and rates 30 days, RERA 7 days, land records 1 day, auctions 12 hours. One property viewed by many buyers costs a few calls a week.
- Works for all states and union territories, using the listing's own state. How much is loaded differs by state: see `https://indiapropertyregister.com/coverage`. A listing whose state is not recognised shows no records.
- Land records show owner names, so they need a signed-in buyer, only cover the listing's own survey number (from the seller's listing), and are limited to 20 a day per buyer. Contact details are never passed on.
- **Legal check** (buyer app → Legal, Seller Studio → Research → Legal search; `register/legal`, [legal-check.ts](backend/src/lib/legal-check.ts)): any plot by state, revenue village and survey number, plus an optional RERA number. It shows restricted land (AP Section 22A and others, matched by survey number), land acquisition, court cases, master plan, deeds, charges, land rates and the RERA builder's cases. Signed-in buyers and sellers only. A new check costs up to ₹2.40 (6 calls); each person gets 20 checks a day and everyone together `LEGAL_CHECK_DAILY_LIMIT` (default 50). Names of owners and parties are never shown or stored.
- **More checks** (same two pages; `register/lookup`, [record-lookup.ts](backend/src/lib/record-lookup.ts)): a RERA agent, a building plan approval or a property-tax record by number, and the housing societies of a city. ₹0.40 to ₹0.80 each, inside the same daily limits. Taxpayer and applicant names and addresses are never shown or stored.
- **Restricted land warning** (buyer app → property page → Government records; `register/restricted`): checks the listed survey number against the village's restricted lists. The village's mandal or district must match the listing. One paid call per village a week.
- Not used on purpose: search by owner name, owner pages and deeds by party name (personal data).
- Licence: showing individual records to our users is allowed; reselling or bulk-copying the data is not. Records are not proof of title, and the app says so next to them.
- The API is described at `https://indiapropertyregister.com/openapi.json` and `/api/docs`. Its search names a district without its LGD code, so codes come from `/state/{lgd}/districts`. After adding the key, open a property with a RERA number and a survey number to check the card fills in.

### eCourtsIndia (court case status)

- A private service (ecourtsindia.com), not the government eCourts site. Set `ECOURTSINDIA_API_KEY` (starts `eci_live_`) in `frontend/seller/.env.local`, or on the `agentmart-seller` service on Render. Without a key the buyer app hides the card, and Seller Studio says it is not set up.
- Buyer app → Legal and Seller Studio → Research → Legal search → **Court case status**, by 16-character CNR number (`court/case`, [ecourts.ts](backend/src/lib/ecourts.ts)). Signed-in buyers and sellers only.
- About ₹1.50 + GST per successful call (pay as you go; check the current price). Answers are kept for a day. Each person gets 10 new lookups a day and everyone together `COURT_CASE_DAILY_LIMIT` (default 30).
- Cases and search results show the details eCourtsIndia sends, including the names of the two sides, their advocates and the judge, to signed-in people only. Kept answers are removed by the first new lookup after their day is over. In search results and the Disputed land list a case loads only when tapped.
- Order PDFs and AI summaries are priced separately and are not used.

## Links only (no data pulled)

`registration.ec.ap.gov.in`, `registration.ap.gov.in`, `rera.ap.gov.in`, `meebhoomi.ap.gov.in`, `crda.ap.gov.in`, `1acre.in`.

## Not used


RealEstateAPI.com (US property data). `REAL_ESTATE_API_KEY` appears in `backend/.env` only as a commented-out line. No code reads it.

## Map tile provider setting

`EXPO_PUBLIC_TILE_URL` (`frontend/.env`) replaces the default Esri tile address. Use `{z}`, `{x}` and `{y}` in the URL. Check any provider's terms before a public launch.

## Server settings shared by the two servers

These are our own settings, not outside services.

| Setting | Where | What it does |
| --- | --- | --- |
| `INTERNAL_API_KEY` | Account server and Seller Studio server, the same value on both | A random value of 32 characters or more. It stops outsiders from calling the price forecast without paying, and lets the account server count sign-in attempts per seller. Until it is set, forecasts still work but are not protected, and the account server logs a warning. |
| `TRUST_PROXY_HOPS` | Account server | How many proxies stand in front of the server. The default is 1 in production and 0 elsewhere. Set it only if the host uses a different number. |
| `BUYER_ORIGINS` | Seller Studio server | Addresses of the hosted buyer website, separated by commas. Only these sites may show Seller Studio inside their pages. Rebuild after changing it. The Android app does not need it. |

Set `INTERNAL_API_KEY` on both servers at the same time, and deploy the account server before Seller Studio.
