import {
  ensureListingAlerts,
  isPromotion,
  recordListingInterest,
  saveListingAlertPreferences,
} from "../lib/listing-alerts";
import {
  createSavedSearch,
  deleteSavedSearch,
  eventAlertsFor,
  listSavedSearches,
  saveEventPreferences,
  updateSavedSearch,
} from "../lib/buyer-events";
import { forgetPropertyViews, propertyViewStats, recordPropertyView } from "../lib/property-views";
import { recordRows } from "../lib/record-cache";
import { forgetBuyerActivity, recordSellerActivity, recordShortlistChange } from "../lib/seller-activity";
import { legalCheck, legalMissing, readLayers, registerCache, restrictedFor } from "../lib/legal-check";
import { recordLookup } from "../lib/record-lookup";
import { rateSeller, ratingsBy, sellerRating, visitOver } from "../lib/seller-ratings";
import { buyRecord, casesOnly, historyView, keepRecord, ownsRecord, plotKey, recordCost, recordFound, recordKey, recordTile } from "../lib/record-views";
import { ecourtsCase, ecourtsKey, ecourtsSearch } from "../lib/ecourts";
import { courtCnr, courtSearchKinds } from "../../../frontend/shared/court-case";
import { runTool, toolRedact } from "../lib/register-tools";
import { isAdmin } from "../lib/access";
import { GEMINI_FLASH_LITE_GENERATE_URL } from "../config/external-services";
import type { LookupKind } from "../../../frontend/shared/record-lookup";
// Request/Response handler shared by the Worker route and the HTTP integration tests.
// Only the explicit public listing projection below may leave the seller workspace.
import {
  hasValue,
  propertyDetailLabels,
} from "../../../frontend/shared/property-fields";
import { landmarkRadii } from "../../../frontend/shared/landmarks";
import { fetchLandmarksWithGoogle as fetchLandmarks } from "../lib/landmarks-server";
import {
  cloudinaryPhotoPattern,
  sizedPhoto,
  cloudinaryVideoPattern,
  sizedVideo,
  storedVideoPattern,
  videoKey,
  videoPoster,
  videoTypes,
} from "../lib/cloudinary";
import { botCleanQuery, botMatches, botNearMatch, botNoMatch } from "../lib/chatbot-search";
import { forgetAiraa, recordAiraa, recordDeletedAiraaChat } from "../lib/airaa-log";
import { botAiAnswer, botAiKeys, botCleanHistory, type BotAiFetch, type BotAiKeys } from "../lib/chatbot-ai";
import { COIN_COSTS, COIN_PACKS, checkPlayPurchase, coinBalance, coinHistory, consumePlayPurchase, creditPurchase, hasPaid, purchaseRecorded, refundCoins, sellerWalletId, SELLER_STARTING_COINS, spendCoins } from "../lib/coins";
import {
  iprAuctions,
  iprCall,
  iprKey,
  iprLand,
  iprNameMatch,
  iprDistrictOf,
  iprDistricts,
  iprPickDistrict,
  iprPickPlot,
  iprPickVillage,
  iprRates,
  iprRera,
  iprLocate,
  iprStateCode,
  iprStateNames,
  iprStateOf,
  iprVillages,
  type IprFetch,
  type IprVillage,
} from "../lib/property-register";
type Database = import("../types").Database;
type User = { id: string; email: string; name: string };
type UserRow = User & { password_hash: string; salt: string };
type PropertyRow = {
  id: string;
  workspace_id: string;
  payload: string;
  updated?: string;
};
type State = {
  saved: string[];
  compared: string[];
  drafts: {
    id: string;
    propertyId: string;
    message: string;
    created: string;
  }[];
};
const emptyState = (): State => ({ saved: [], compared: [], drafts: [] });
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const memoryLimits = new Map<string, { attempts: number; expires: number }>();
const digest = async (text: string) =>
  hex(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const fail = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), { status });
};
// Visit rules: no changes within 2 hours of the visit, and at most two reschedules.
const visitLockMs = 2 * 3600000,
  maxReschedules = 2;
const publicWhere =
  "kind='property' AND json_extract(payload,'$.published')=1 AND json_extract(payload,'$.status')='Available'";
// Buyers can browse published properties that have since been sold or rented (shown with a Sold / Rented tag).
// Enquiries, documents, search and alerts still use publicWhere, so only available properties can be acted on.
const listedWhere =
  "kind='property' AND json_extract(payload,'$.published')=1 AND json_extract(payload,'$.status') IN ('Available','Sold','Rented')";
// Landmarks around a listing are fetched once and kept for a week. A failed search is not retried for two minutes.
const landmarkMaxAge = 7 * 86400000,
  landmarkFailures = new Map<string, number>();
// India Property Register answers are paid per call, so each is kept: places and rates for 30 days, RERA for 7, land records for 1, auctions for 12 hours.
const registerDay = 86400000,
  registerSource = "India Property Register (indiapropertyregister.com)";

async function passwordHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: encoder.encode(salt),
        iterations: 100000,
      },
      key,
      256,
    ),
  );
}
// The address to count the AI chat limit against. Cloudflare sets cf-connecting-ip. Render does not, but its proxy adds the
// caller's address as the last entry of X-Forwarded-For, which a caller cannot fake, so that entry is used there.
function chatClientIp(req: Request) {
  const cloudflare = req.headers.get("cf-connecting-ip");
  if (cloudflare) return cloudflare;
  const forwarded = (req.headers.get("x-forwarded-for") || "").split(",").map((part) => part.trim()).filter(Boolean);
  return forwarded.at(-1) || "local";
}

function equal(a: string, b: string) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}
function text(value: unknown, label: string, max: number, min = 1) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max
  )
    fail(`${label} must contain ${min}–${max} characters.`);
  return (value as string).trim();
}
// Languages the app can show, and translations kept in this server's memory so a repeated text is not translated twice.
const translateLanguages: Record<string, string> = { te: "Telugu", hi: "Hindi", ta: "Tamil", kn: "Kannada", bn: "Bengali", ml: "Malayalam", gu: "Gujarati", mr: "Marathi", pa: "Punjabi", or: "Odia", as: "Assamese", ur: "Urdu", sa: "Sanskrit" };
const translationCache = new Map<string, string>();
// The place names Airaa may mention, refreshed every 10 minutes so most messages do not load the listings.
let chatCityCache = { until: 0, cities: [] as string[] };
// ---- Home Planner designs ----
const HOUSE_PLAN_ID = /^[A-Za-z0-9_-]{1,64}$/, HOUSE_PLAN_LIMIT = 50, HOUSE_PLAN_BYTES = 524288;
// Checks the shape and size of a saved plan; the app reads it back through its own normaliser, so only structure is enforced here.
function validateHousePlan(b: Record<string, unknown>) {
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  if (!name) fail("Give the plan a name.");
  const input = b.input;
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("The plan settings are missing.");
  const doc = b.doc ?? null;
  if (doc !== null) {
    const d = doc as { kind?: unknown; floors?: unknown };
    if (typeof doc !== "object" || Array.isArray(doc) || d.kind !== "ismart-house-plan" || !Array.isArray(d.floors) || d.floors.length < 1 || d.floors.length > 12)
      fail("The edited design is not a valid house plan.");
    for (const f of d.floors as unknown[]) {
      if (!f || typeof f !== "object" || Array.isArray(f)) fail("The edited design is not a valid house plan.");
      for (const key of ["rooms", "walls", "openings", "items", "labels", "dims"]) {
        const list = (f as Record<string, unknown>)[key];
        if (list !== undefined && (!Array.isArray(list) || list.length > 2000)) fail("The edited design is too large.");
      }
    }
  }
  return { name, input: input as Record<string, unknown>, doc: doc as Record<string, unknown> | null };
}

async function body(req: Request, maximum = 65536): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    fail("Use application/json.", 415);
  const reader = req.body?.getReader();
  if (!reader) fail("A JSON body is required.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader!.read();
    if (done) break;
    length += value.length;
    if (length > maximum) {
      await reader!.cancel();
      fail(`Request exceeds ${Math.round(maximum / 1024)} KiB.`, 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  let result;
  try {
    result = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    fail("Invalid JSON.");
  }
  if (!result || typeof result !== "object" || Array.isArray(result))
    fail("Expected a JSON object.");
  return result;
}
function validateState(value: Record<string, unknown>): State {
  function ids(input: unknown, max: number): string[] {
    if (
      !Array.isArray(input) ||
      input.length > max ||
      input.some((id) => typeof id !== "string" || !id || id.length > 100)
    )
      fail(`Expected up to ${max} property IDs.`);
    return [...new Set(input as string[])];
  }
  if (!Array.isArray(value.drafts) || value.drafts.length > 100)
    fail("Expected up to 100 drafts.");
  const drafts = (value.drafts as Record<string, unknown>[]).map((d) => {
    if (!d || typeof d !== "object") fail("Invalid draft.");
    const created = text(d.created, "Draft date", 40);
    if (!Number.isFinite(Date.parse(created))) fail("Invalid draft date.");
    return {
      id: text(d.id, "Draft ID", 100),
      propertyId: text(d.propertyId, "Property ID", 100),
      message: text(d.message, "Message", 2000),
      created,
    };
  });
  if (new Set(drafts.map((d) => d.id)).size !== drafts.length)
    fail("Draft IDs must be unique.");
  return {
    saved: ids(value.saved, 200),
    compared: ids(value.compared, 3),
    drafts,
  };
}
// Buyers only ever receive the last 4 digits of the seller mobile number; the full number stays in the seller workspace.
function maskPhone(value: unknown) {
  const digits = typeof value === "string" ? value.replace(/\D/g, "") : "";
  return digits.length >= 10 ? `XXXXXX${digits.slice(-4)}` : undefined;
}
const photoPattern = /^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i;
function photoOf(p: { photo?: unknown }) {
  return typeof p.photo === "string" &&
    photoPattern.test(p.photo) &&
    p.photo.length <= 700000
    ? p.photo
    : undefined;
}
// Every photo of a listing (up to 8): Cloudinary addresses as they are, and photos stored inside the listing served by /api/buyer/photo
// with their position, so the buyer app can show them all, not only the cover.
function galleryOf(
  p: { photo?: unknown; photos?: unknown },
  id: string,
  origin: string,
) {
  const list = Array.isArray(p.photos) && p.photos.length ? p.photos : [p.photo];
  const out: string[] = [];
  list.slice(0, 8).forEach((item, index) => {
    if (typeof item !== "string") return;
    if (cloudinaryPhotoPattern.test(item)) out.push(sizedPhoto(item, 1200));
    else if (photoPattern.test(item) && item.length <= 700000)
      out.push(`${origin}/api/buyer/photo?id=${encodeURIComponent(id)}&i=${index}&v=${item.length}`);
  });
  return out;
}
function coverOf(
  p: { photo?: unknown; photos?: unknown },
  id: string,
  origin: string,
) {
  if (typeof p.photo === "string" && cloudinaryPhotoPattern.test(p.photo))
    return sizedPhoto(p.photo);
  const embedded = photoOf(p);
  return embedded
    ? `${origin}/api/buyer/photo?id=${encodeURIComponent(id)}&v=${embedded.length}`
    : undefined;
}
// The list sends a small web address for each photo instead of the whole picture, so it loads fast and the phone fetches and caches each image on demand.
function listing(row: PropertyRow, origin: string) {
  const p = JSON.parse(row.payload);
  const string = (value: unknown, max = 250) =>
    typeof value === "string" ? value.slice(0, max) : "";
  const opt = (value: unknown) =>
    hasValue(value) ? string(value).trim() : undefined;
  const number = (value: unknown) =>
    value !== null &&
    value !== "" &&
    value !== undefined &&
    Number.isFinite(Number(value))
      ? Number(value)
      : undefined;
  // Only details the seller actually filled in are sent; empty or placeholder values are left out entirely.
  const insights = Object.fromEntries(
    Object.keys(propertyDetailLabels)
      .map(
        (key) =>
          [
            key,
            typeof p.insights?.[key] === "number" &&
            Number.isFinite(p.insights[key])
              ? p.insights[key]
              : string(p.insights?.[key]).trim(),
          ] as const,
      )
      .filter(([, value]) => hasValue(value)),
  );
  const amenities = Array.isArray(p.insights?.amenities)
    ? p.insights.amenities
    : typeof p.amenities === "string"
      ? p.amenities.split(",")
      : Array.isArray(p.amenities)
        ? p.amenities
        : [];
  const coordinates =
    p.geoConfirmed === true &&
    number(p.lat) !== undefined &&
    number(p.lon) !== undefined &&
    Math.abs(Number(p.lat)) <= 85 &&
    Math.abs(Number(p.lon)) <= 180;
  return {
    id: row.id,
    title: p.title,
    type: p.type,
    purpose: p.purpose,
    status: p.status === "Sold" || p.status === "Rented" ? p.status : "Available",
    price: Number(p.price),
    area: Number(p.area),
    unit: p.unit,
    city: p.city,
    locality: p.village,
    facing: hasValue(p.facing) ? string(p.facing) : undefined,
    bedrooms: number(p.bhk ?? p.bedrooms),
    district: opt(p.district),
    mandal: opt(p.mandal),
    plotCode: opt(p.plotCode),
    survey: opt(p.survey),
    approval: opt(p.approval),
    seller: opt(p.seller),
    road: number(p.road),
    contact: maskPhone(p.phone),
    latitude: coordinates ? Number(p.lat) : undefined,
    longitude: coordinates ? Number(p.lon) : undefined,
    video:
      typeof p.video === "string" && cloudinaryVideoPattern.test(p.video)
        ? sizedVideo(p.video)
        : typeof p.video === "string" && storedVideoPattern.test(p.video)
          ? `${origin}/api/buyer/video?token=${encodeURIComponent(p.video.slice(16))}`
          : undefined,
    videoPoster:
      typeof p.video === "string" && cloudinaryVideoPattern.test(p.video)
        ? videoPoster(p.video)
        : undefined,
    photo: coverOf(p, row.id, origin),
    photos: galleryOf(p, row.id, origin),
    insights,
    amenities: amenities
      .filter((value: unknown) => typeof value === "string")
      .slice(0, 20)
      .map((value: string) => value.trim().slice(0, 100))
      .filter(Boolean),
    description: typeof p.description === "string" ? p.description : "",
    highlights: Array.isArray(p.highlights)
      ? p.highlights.filter((x: unknown) => typeof x === "string").slice(0, 20)
      : [],
  };
}

export function createBuyerHandler(
  db: Database | undefined,
  options: {
    origins?: string[];
    accountApi?: string;
    documents?: { bucket?: import("../types").DocumentStore; key?: string };
    register?: { key?: string; fetcher?: IprFetch };
    court?: { key?: string; fetcher?: IprFetch };
    prediction?: { url?: string; fetcher?: BotAiFetch };
    // Seller Studio runs on the same server, so its signed-in sellers can use the legal check without a buyer account.
    seller?: import("../types").GetSellerIdentity;
    ai?: { keys?: BotAiKeys; fetcher?: BotAiFetch };
    // The OR-Tools layout solver (lib/layout-solver.ts). Passed in because it starts a process, which not every place that runs this handler can.
    layout?: import("../lib/layout-solver").LayoutService;
  } = {},
) {
  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url),
      origin = req.headers.get("origin");
    const local =
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname);
    let allowed =
      !origin ||
      origin === url.origin ||
      (options.origins || []).includes(origin);
    try {
      if (
        local &&
        url.protocol === "http:" &&
        origin &&
        new URL(origin).hostname === url.hostname &&
        new URL(origin).protocol === "http:"
      )
        allowed = true;
    } catch {
      /* Invalid origin is rejected. */
    }
    const headers: Record<string, string> = {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Origin",
    };
    if (allowed && origin) headers["Access-Control-Allow-Origin"] = origin;
    const json = (data: unknown, status = 200) =>
      Response.json(data, { status, headers });
    try {
      if (!allowed) fail("Origin is not allowed.", 403);
      if (req.method === "OPTIONS")
        return new Response(null, {
          status: 204,
          headers: {
            ...headers,
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Authorization, Content-Type",
            "Access-Control-Max-Age": "600",
          },
        });
      if (!db) fail("Database is not configured.", 503);
      const database = db!;
      const path = url.pathname
        .replace(/^\/api\/buyer\//, "")
        .replace(/\/$/, "");
      const now = Date.now();
      async function limit(key: string, maximum: number, windowMs = 900000) {
        const hashed = await digest(key);
        let attempts = 0;
        try {
          const row = await database
            .prepare(
              "INSERT INTO buyer_rate_limits(key,attempts,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN buyer_rate_limits.expires<=? THEN 1 ELSE buyer_rate_limits.attempts+1 END, expires=CASE WHEN buyer_rate_limits.expires<=? THEN excluded.expires ELSE buyer_rate_limits.expires END RETURNING attempts",
            )
            .bind(hashed, now + windowMs, now, now)
            .first<{ attempts: number }>();
          attempts = Number(row?.attempts || 0);
        } catch (error) {
          // The shared limiter table is unavailable. Keep the service working by counting in this server's memory instead.
          console.error("Rate limit table failed:", error);
          const kept = memoryLimits.get(hashed);
          const entry =
            kept && kept.expires > now
              ? kept
              : { attempts: 0, expires: now + windowMs };
          entry.attempts++;
          memoryLimits.set(hashed, entry);
          attempts = entry.attempts;
          if (memoryLimits.size > 5000)
            for (const [k, v] of memoryLimits)
              if (v.expires <= now) memoryLimits.delete(k);
        }
        if (attempts > maximum) {
          headers["Retry-After"] = String(Math.round(windowMs / 1000));
          fail(
            windowMs > 900000
              ? "You have reached today's limit. Try again tomorrow."
              : "Too many attempts. Try again in 15 minutes.",
            429,
          );
        }
      }
      async function session() {
        const token = req.headers
          .get("authorization")
          ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
        if (!token) fail("Sign in to your Buyer account.", 401);
        const hash = await digest(token!);
        const user = await database
          .prepare(
            "SELECT u.id,u.email,u.name FROM buyer_sessions s JOIN buyer_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?",
          )
          .bind(hash, now)
          .first<User>();
        if (!user) fail("Your session expired. Sign in again.", 401);
        return { user: user!, hash };
      }
      async function issue(user: User) {
        const token = random(),
          expires = now + 7 * 86400000;
        await database.batch([
          database
            .prepare("DELETE FROM buyer_sessions WHERE expires<=?")
            .bind(now),
          database
            .prepare("DELETE FROM buyer_rate_limits WHERE expires<=?")
            .bind(now),
          database
            .prepare(
              "INSERT INTO buyer_sessions(token_hash,user_id,expires) VALUES(?,?,?)",
            )
            .bind(await digest(token), user.id, expires),
          database
            .prepare(
              "INSERT OR IGNORE INTO buyer_state(user_id,payload,version) VALUES(?,?,0)",
            )
            .bind(user.id, JSON.stringify(emptyState())),
        ]);
        return {
          token,
          expires,
          user: { id: user.id, email: user.email, name: user.name },
        };
      }
      if (path === "health" && req.method === "GET") {
        await database.prepare("SELECT id FROM buyer_users LIMIT 1").first();
        return json({ ok: true });
      }
      if (
        ["auth/register", "auth/login"].includes(path) &&
        req.method === "POST"
      ) {
        await limit(
          `auth-ip:${chatClientIp(req)}`,
          50,
        );
        const b = await body(req),
          email = text(b.email, "Email", 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          fail("Enter a valid email.");
        if (
          typeof b.password !== "string" ||
          b.password.length < 10 ||
          b.password.length > 128
        )
          fail("Password must contain 10–128 characters.");
        await limit(`auth-email:${email}`, 10);
        if (path === "auth/register") {
          const name = text(b.name, "Name", 100),
            id = crypto.randomUUID(),
            salt = random();
          const password = await passwordHash(b.password as string, salt);
          const result = await database
            .prepare(
              "INSERT OR IGNORE INTO buyer_users(id,email,name,password_hash,salt,created) VALUES(?,?,?,?,?,?)",
            )
            .bind(id, email, name, password, salt, new Date(now).toISOString())
            .run();
          if (!result.meta.changes)
            fail("An account with this email already exists.", 409);
          return json(await issue({ id, name, email }), 201);
        }
        const user = await database
          .prepare("SELECT * FROM buyer_users WHERE email=?")
          .bind(email)
          .first<UserRow>();
        const candidate = await passwordHash(
          b.password as string,
          user?.salt || "unknown-user-fixed-salt",
        );
        if (!user || !equal(candidate, user.password_hash))
          fail("Email or password is incorrect.", 401);
        return json(await issue(user!));
      }
      // Published, available listings, newest first: the current workspace listings plus the legacy table.
      async function publishedRows(max: number, withClosed = false) {
        const current = recordRows<PropertyRow>(database, `WHERE ${withClosed ? listedWhere : publicWhere} ORDER BY updated DESC,id LIMIT ?`, [max]);
        // The supplied database also has the original published properties in public."Property".
        // Read them for Buyer discovery without copying or changing the legacy records.
        const pg = (database as any).pool as
          | { query: (sql: string) => Promise<{ rows: any[] }> }
          | undefined;
        let legacy: PropertyRow[] = [];
        // The older table is read while the current listings are loading.
        const readLegacy = async () => {
          if (!pg?.query) return;
          // The legacy table's columns have changed over time (type → typeCode, bhk → bedrooms, village → locality).
          // Whole rows are read as JSON so a renamed column cannot break the query, and a failure here never hides
          // the workspace listings.
          try {
            const tables = await pg.query(
              "SELECT to_regclass('public.\"Property\"') IS NOT NULL AS has_property, to_regclass('public.\"User\"') IS NOT NULL AS has_user",
            );
            if (tables.rows[0]?.has_property) {
              const people = tables.rows[0].has_user
                ? 'LEFT JOIN public."User" u ON u.id=p."ownerId"'
                : "LEFT JOIN (SELECT NULL::text AS id, NULL::text AS name) u ON false";
              const old = await pg.query(
                `SELECT to_jsonb(p) AS p,u.name AS seller_name FROM public."Property" p ${people} WHERE p.published=true ORDER BY p."createdAt" DESC,p.id`,
              );
              legacy = old.rows.map(({ p, seller_name }) => ({
                id: String(p.id),
                workspace_id: "",
                updated: new Date(p.createdAt).toISOString(),
                payload: JSON.stringify({
                  title: p.title,
                  type: p.type ?? p.typeCode,
                  purpose: p.purpose,
                  city: p.city,
                  village: p.village ?? p.locality,
                  locality: p.locality,
                  price: p.price,
                  area: p.area,
                  unit: p.unit,
                  facing: p.facing,
                  road: p.road,
                  bhk: p.bhk ?? p.bedrooms,
                  published: p.published,
                  status: "Available",
                  description: p.description,
                  seller: seller_name || "",
                  createdAt: p.createdAt,
                }),
              }));
            }
          } catch (error) {
            console.error("Legacy Property listings skipped:", error);
          }
        };
        const [rows] = await Promise.all([current, readLegacy()]);
        const byId = new Map<string, PropertyRow>();
        for (const row of [...legacy, ...rows]) byId.set(row.id, row); // Current workspace listings win ID collisions.
        return [...byId.values()].sort(
          (a, b) =>
            (Date.parse(b.updated || "") || 0) -
              (Date.parse(a.updated || "") || 0) || a.id.localeCompare(b.id),
        );
      }
      if (path === "listings" && req.method === "GET") {
        const limitValue = Number(url.searchParams.get("limit") || 50),
          offset = Number(url.searchParams.get("offset") || 0);
        if (
          !Number.isInteger(limitValue) ||
          limitValue < 1 ||
          limitValue > 100 ||
          !Number.isInteger(offset) ||
          offset < 0 ||
          offset > 100000
        )
          fail("Invalid pagination.");
        const combined = await publishedRows(limitValue + offset + 1, true);
        const page = combined.slice(offset, offset + limitValue);
        // How many times buyers opened each property (the same count the seller sees), shown on the buyer cards too.
        const views = await propertyViewStats(database, page.map((row) => row.id)).catch((error) => {
          console.error("Property view counts skipped:", error);
          return new Map<string, { views: number }>();
        });
        return json({
          listings: page.map((row) => ({ ...listing(row, url.origin), views: views.get(row.id)?.views ?? 0 })),
          nextOffset:
            combined.length > offset + limitValue ? offset + limitValue : null,
        });
      }
      if (path === "transcribe" && req.method === "POST") {
        // Airaa's voice typing: a short recording becomes text with Google Gemini, so it works in Expo Go too. Signed-in buyers and sellers only, limited per account.
        // Buyers send their app token; Seller Studio pages (on this server) use the seller's sign-in instead, as the legal check does.
        const seller = req.headers.get("authorization") ? null : await options.seller?.();
        const person = seller ? `seller:${seller.userId}` : `buyer:${(await session()).user.id}`;
        const key = botAiKeys().gemini || "";
        if (!key) fail("Voice typing is not set up on the server yet.", 503);
        const b = await body(req, 2_900_000);
        const mime = typeof b.mime === "string" && /^audio\/(mp4|m4a|aac|wav|mpeg|webm|ogg)$/.test(b.mime) ? b.mime : "";
        if (!mime) fail("Unsupported recording type.", 400);
        const audio = typeof b.audio === "string" ? b.audio : "";
        // About 2 MB of base64 is roughly 30 seconds of compressed speech.
        if (!audio || audio.length > 2_800_000) fail("The recording is empty or too long. Keep it under about 30 seconds.", 400);
        if (!/^[A-Za-z0-9+/=]+$/.test(audio)) fail("Invalid recording.", 400);
        const spoken = b.lang === "te" ? "Telugu" : b.lang === "hi" ? "Hindi" : "English";
        await limit(`voice:${person}`, 120);
        const response = await fetch(GEMINI_FLASH_LITE_GENERATE_URL, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ parts: [
              { text: `Transcribe this ${spoken} speech exactly. Reply with only the transcript, in its own script, with no notes, quotes or labels. If there is no speech, reply with an empty string.` },
              { inline_data: { mime_type: mime, data: audio } },
            ] }],
            generationConfig: { temperature: 0, maxOutputTokens: 400 },
          }),
          signal: AbortSignal.timeout(20000),
        }).catch(() => null);
        if (!response?.ok) fail("Could not transcribe that recording. Try again.", 502);
        const result = (await response!.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
        const transcript = (result?.candidates?.[0]?.content?.parts ?? []).map(p => p.text || "").join("").trim().slice(0, 500);
        return json({ text: transcript });
      }
      if (path === "translate" && req.method === "POST") {
        // Screen text that has no stored translation yet (new screens, property descriptions, replies) is translated with Google Gemini
        // and remembered, so every screen follows the chosen language. Signed-in buyers and sellers only, limited per account.
        const seller = req.headers.get("authorization") ? null : await options.seller?.();
        const person = seller ? `seller:${seller.userId}` : `buyer:${(await session()).user.id}`;
        const key = botAiKeys().gemini || "";
        if (!key) fail("Translation is not set up on the server yet.", 503);
        const b = await body(req);
        const target = typeof b.lang === "string" ? translateLanguages[b.lang] : undefined;
        if (!target) fail("Unsupported language.", 400);
        const texts = Array.isArray(b.texts) ? b.texts.filter((x): x is string => typeof x === "string" && x.trim().length > 0 && x.length <= 800) : [];
        if (!texts.length || texts.length > 40) fail("Send between 1 and 40 short texts.", 400);
        const result: Record<string, string> = {};
        const missing: string[] = [];
        for (const text of texts) {
          const kept = translationCache.get(`${b.lang}\u0000${text}`);
          if (kept !== undefined) result[text] = kept; else missing.push(text);
        }
        if (missing.length) {
          await limit(`translate:${person}`, 400);
          const response = await fetch(GEMINI_FLASH_LITE_GENERATE_URL, {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `Translate each text in this JSON array of app screen texts from English into ${target}, in its own script. Keep placeholders such as {count} or {name}, numbers, currency symbols, brand names (iSmart Realty, Airaa) and abbreviations such as EMI, RERA, EC unchanged. Reply with only a JSON array of strings: the same length and order as the input.\n${JSON.stringify(missing)}` }] }],
              generationConfig: { temperature: 0, maxOutputTokens: 8000, responseMimeType: "application/json" },
            }),
            signal: AbortSignal.timeout(25000),
          }).catch(() => null);
          if (!response?.ok) fail("Could not translate right now.", 502);
          const data = (await response!.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
          let translated: unknown;
          try { translated = JSON.parse((data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text || "").join("")); } catch { translated = null; }
          if (!Array.isArray(translated) || translated.length !== missing.length) fail("Could not translate right now.", 502);
          missing.forEach((text, index) => {
            const value = (translated as unknown[])[index];
            if (typeof value !== "string" || !value.trim()) return;
            result[text] = value;
            if (translationCache.size >= 20000) translationCache.delete(translationCache.keys().next().value as string);
            translationCache.set(`${b.lang}\u0000${text}`, value);
          });
        }
        return json({ translations: result });
      }
      // Coins: the balance and the packs, and a Google Play purchase that adds coins once after Google confirms it.
      // A seller tops up: the Android app buys the pack with Google Play and passes the purchase here. The server checks it with Google
      // and adds the coins to the seller wallet once.
      if (path === "seller/coins/purchase" && req.method === "POST") {
        const seller = await options.seller?.();
        if (!seller) fail("Sign in to your Seller account.", 401);
        const b = await body(req);
        const productId = text(b.productId, "Coin pack", 64);
        const purchaseToken = text(b.purchaseToken, "Purchase", 4096);
        if (!COIN_PACKS[productId]) fail("That coin pack does not exist.");
        await limit(`seller-coins-purchase-ip:${chatClientIp(req)}`, 30, 86400000);
        const id = await sellerWalletId(database, seller!.userId, seller!.email, seller!.fullName || seller!.displayName);
        try {
          const purchase = await checkPlayPurchase(productId, purchaseToken);
          if (purchase.consumed && !(await purchaseRecorded(database, purchaseToken))) throw new Error("This purchase was already used.");
        } catch (error) {
          fail(error instanceof Error ? error.message : "The purchase could not be checked.", 402);
        }
        const result = await creditPurchase(database, id, productId, purchaseToken);
        await consumePlayPurchase(productId, purchaseToken).catch((error) => console.error("Play consume failed:", error instanceof Error ? error.message : error));
        return json({ credited: result.credited, balance: result.balance });
      }
      // The seller wallet: the starting coins and the Airaa charges. Sellers top up through the seller app.
      if (path === "seller/coins" && req.method === "GET") {
        const seller = await options.seller?.();
        if (!seller) fail("Sign in to your Seller account.", 401);
        const id = await sellerWalletId(database, seller!.userId, seller!.email, seller!.fullName || seller!.displayName);
        return json({ balance: await coinBalance(database, id), cost: COIN_COSTS.airaaReply, freeReplies: COIN_COSTS.airaaFreeReplies, starter: SELLER_STARTING_COINS, packs: COIN_PACKS });
      }
      if (path === "seller/coins/history" && req.method === "GET") {
        const seller = await options.seller?.();
        if (!seller) fail("Sign in to your Seller account.", 401);
        const id = await sellerWalletId(database, seller!.userId, seller!.email, seller!.fullName || seller!.displayName);
        return json({ entries: await coinHistory(database, id) });
      }
      if (path === "coins" && req.method === "GET") {
        const user = await session();
        return json({ balance: await coinBalance(database, user.user.id), packs: COIN_PACKS });
      }
      if (path === "coins/history" && req.method === "GET") {
        const user = await session();
        return json({ entries: await coinHistory(database, user.user.id) });
      }
      if (path === "coins/purchase" && req.method === "POST") {
        const user = await session();
        const b = await body(req);
        const productId = text(b.productId, "Coin pack", 64);
        const purchaseToken = text(b.purchaseToken, "Purchase", 4096);
        if (!COIN_PACKS[productId]) fail("That coin pack does not exist.");
        await limit(`coins-purchase-ip:${chatClientIp(req)}`, 30, 86400000);
        try {
          const purchase = await checkPlayPurchase(productId, purchaseToken);
          if (purchase.consumed && !(await purchaseRecorded(database, purchaseToken))) throw new Error("This purchase was already used.");
        } catch (error) {
          fail(error instanceof Error ? error.message : "The purchase could not be checked.", 402);
        }
        const result = await creditPurchase(database, user.user.id, productId, purchaseToken);
        // Google refunds a purchase that is not marked as used, so it is marked after the coins are recorded.
        await consumePlayPurchase(productId, purchaseToken).catch((error) => console.error("Play consume failed:", error instanceof Error ? error.message : error));
        return json({ credited: result.credited, balance: result.balance });
      }
      // Future price trends: each forecast costs coins. The app asks first (428) and resends with payWith: true. The forecast comes from
      // the price prediction service (PRICE_PREDICTION_API_URL), and the coins come back if that service fails.
      if (path === "trends/forecast" && req.method === "POST") {
        const user = await session();
        const b = await body(req);
        const prices = Array.isArray(b.prices)
          ? b.prices.map(Number).filter((x) => Number.isFinite(x) && x >= 0)
          : [];
        const years = Number.isInteger(Number(b.years)) && Number(b.years) >= 1 && Number(b.years) <= 20 ? Number(b.years) : 10;
        if (prices.length < 2 || prices.length > 500) fail("Send between 2 and 500 yearly prices.");
        const cost = COIN_COSTS.trendForecast;
        if (b.payWith !== true)
          return json({ error: `Future price trends cost ${cost} coins. Do you want to spend ${cost} coins from your wallet to get them?`, cost, confirm: true }, 428);
        if (!(await spendCoins(database, user.user.id, cost, "trends", "forecast")))
          return json({ error: `You need ${cost} coins for future price trends. Top up in the Wallet.`, cost }, 402);
        const refund = (why: string) => refundCoins(database, user.user.id, cost, `trends:${why}`);
        const base = (options.prediction?.url ?? process.env.PRICE_PREDICTION_API_URL ?? "").trim();
        if (!base) {
          await refund("not-set-up");
          fail("Future price trends are not set up on this server.", 503);
        }
        try {
          const response = await (options.prediction?.fetcher || fetch)(`${base.replace(/\/$/, "")}/api/v1/price-prediction/forecast`, {
            method: "POST",
            // The shared key tells the forecast service that this request was paid for here.
            headers: { "Content-Type": "application/json", ...(process.env.INTERNAL_API_KEY ? { "X-Internal-Key": process.env.INTERNAL_API_KEY.trim() } : {}) },
            body: JSON.stringify({ prices, years }),
          });
          const result = (await response.json().catch(() => null)) as { success?: boolean; message?: string } | null;
          if (!response.ok || !result?.success) {
            await refund("service-error");
            return json({ error: result?.message || "The forecast could not be made. No coins were taken." }, 502);
          }
          return json(result);
        } catch {
          await refund("unreachable");
          return json({ error: "The forecast service did not answer. No coins were taken." }, 502);
        }
      }
      // ---- Layout search (Home Planner) ----
      // The OR-Tools solver, on this server: free, nothing stored, nothing sent elsewhere. The app keeps the planner's own layout unless a better one
      // comes back, so "busy", "timeout" and "infeasible" are ordinary answers here, not failures.
      if (path === "layout") {
        const solver = options.layout;
        if (req.method === "GET") return json({ enabled: solver?.enabled() ?? false, seconds: solver?.seconds() ?? 0 });
        if (req.method === "POST") {
          const { user } = await session();
          if (!solver?.enabled()) return json({ status: "unavailable", error: "The layout search is not available on this server." }, 503);
          await limit(`layout:${user.id}`, 15);
          await limit(`layout-day:${user.id}`, 100, 86400000);
          const answer = await solver.solve(await body(req, 131072), req.signal);
          if (answer.status === "invalid") return json({ error: `The layout request is not valid (${answer.problem}).` }, 422);
          return json(answer);
        }
        fail("Endpoint not found.", 404);
      }
      // How many free Airaa replies this buyer has left, and what the next reply costs.
      if (path === "airaa/allowance" && req.method === "GET") {
        const who = (await session()).user.id;
        const counted = await database
          .prepare("SELECT COUNT(*) AS n FROM airaa_messages WHERE user_id=? AND answered=1")
          .bind(who)
          .first<{ n: number }>()
          .catch(() => null);
        const used = Number(counted?.n) || 0;
        return json({ free: COIN_COSTS.airaaFreeReplies, used, freeLeft: Math.max(0, COIN_COSTS.airaaFreeReplies - used), cost: COIN_COSTS.airaaReply });
      }
      if (path === "chat" && req.method === "POST") {
        // Airaa, the iSmart Realty assistant. Gemini writes the reply and, when the person asks to find properties, the search
        // filters. The server applies the filters to the published listings and returns the matches as cards. Signed-in people only.
        const b = await body(req),
          message = text(b.message, "Message", 100000);
        const chatListings = async () => (await publishedRows(2000))
          .map((row) => listing(row, url.origin))
          .map((p) => ({
            id: p.id,
            title: p.title,
            type: p.type,
            purpose: p.purpose,
            price: p.price,
            area: p.area,
            unit: p.unit,
            city: p.city,
            locality: p.locality,
            facing: p.facing,
            bedrooms: p.bedrooms,
            photo: p.photo,
          }));
        const role = b.role === "seller" ? ("seller" as const) : ("buyer" as const),
          lang = b.lang === "te" || b.lang === "hi" ? b.lang : ("en" as const),
          previous = botCleanQuery(b.context);
        // Every exchange is saved in the database (see lib/airaa-log.ts). A signed-in buyer is recorded by id.
        const who = await session().then((s) => s.user.id, () => "");
        // A buyer pays from their own wallet. A seller pays from the seller wallet, which starts with SELLER_STARTING_COINS.
        const sellerUser = role === "seller" && !req.headers.get("authorization") ? await options.seller?.() : null;
        const payer = sellerUser ? await sellerWalletId(database, sellerUser.userId, sellerUser.email, sellerUser.fullName || sellerUser.displayName) : who;
        // Every reply costs the service money, so only signed-in people are answered, whichever role the request names.
        if (!payer) fail("Sign in to chat with Airaa.", 401);
        // The request limit, the number of replies used and the listings are read at the same time, so the person waits less.
        const cityLoad = chatCityCache.until <= Date.now() ? chatListings() : undefined;
        cityLoad?.catch(() => undefined);
        const [, counted] = await Promise.all([
          limit(`airaa:${payer}`, 60),
          database
            .prepare("SELECT COUNT(*) AS n FROM airaa_messages WHERE user_id=? AND answered=1")
            .bind(payer)
            .first<{ n: number }>()
            .catch(() => null),
        ]);
        const note = (reply: string, source: "ai" | "fallback", count: number) =>
          recordAiraa(database, { userId: payer, role, lang, message, reply, source, answered: source !== "fallback", listings: count });
        const keys = options.ai?.keys ?? botAiKeys();
        const unavailable = "Airaa could not answer right now. Please try again in a moment.";
        const fallback = async (reply: string) => {
          await note(reply, "fallback", 0);
          return json({ reply, listings: [], total: 0 });
        };
        // Gemini writes every reply. Without a Gemini key, or if Gemini fails, the reply says so.
        if (!keys.gemini) return fallback(unavailable);
        // A buyer's first free replies are free; after that each reply costs coins. The app asks first and resends with payWith: true
        // when the buyer agrees. 428 means "ask first", 402 means not enough coins. A seller pays from the seller wallet.
        let airaaCharged = false;
        if (payer) {
          if ((Number(counted?.n) || 0) >= COIN_COSTS.airaaFreeReplies) {
            const cost = COIN_COSTS.airaaReply;
            if (b.payWith !== true)
              return json({ error: `After your ${COIN_COSTS.airaaFreeReplies} free prompts, each Airaa reply costs ${cost} coins. Do you want to spend ${cost} coins from your wallet to ask this?`, cost, confirm: true }, 428);
            if (!(await spendCoins(database, payer, cost, "airaa", "chat")))
              return json({ error: "You are out of coins. Top up in the Wallet to keep chatting with Airaa.", cost }, 402);
            airaaCharged = true;
          }
        }
        // The listings are loaded only for the cities (every 10 minutes) and for a property search.
        let loaded: Awaited<ReturnType<typeof chatListings>> | undefined;
        if (cityLoad) {
          loaded = await cityLoad;
          chatCityCache = { until: Date.now() + 600000, cities: [...new Set(loaded.map((p) => p.city).filter(Boolean))] };
        }
        const cities = chatCityCache.cities;
        const ai = await botAiAnswer(
          {
            message,
            role,
            cities,
            history: botCleanHistory(b.history),
            previous,
          },
          { keys, fetcher: options.ai?.fetcher },
        );
        if (!ai?.reply) {
          // Gemini did not answer, so the coins for this prompt come back.
          if (airaaCharged) await refundCoins(database, payer, COIN_COSTS.airaaReply, "chat");
          return fallback(unavailable);
        }
        // The cards are the published listings that match the search Gemini picked. A search with no match says so.
        const pool = loaded ?? (ai.search ? await chatListings() : []);
        let matches = ai.search ? pool.filter((p) => botMatches(p, ai.search!)) : [];
        let reply = ai.reply;
        if (ai.search && !matches.length) {
          // Nothing matches exactly. Show the closest listings in the same place and type, above or below the price limit, and say so.
          const { minPrice, maxPrice, ...withoutPrice } = ai.search;
          const target = maxPrice ?? minPrice;
          if (target) {
            const near = pool
              .filter((p) => botMatches(p, withoutPrice))
              .sort((a, b) => Math.abs(a.price - target) - Math.abs(b.price - target));
            if (near.length) {
              matches = near;
              reply = botNearMatch(lang);
            }
          }
          if (!matches.length) reply = botNoMatch(lang);
        }
        await note(reply, "ai", matches.length);
        return json({
          reply,
          listings: matches.slice(0, 5),
          total: matches.length,
          ...(ai.search ? { query: ai.search } : {}),
          ai: true,
        });
      }
      if (path === "chat/delete" && req.method === "POST") {
        // The person cleared the conversation on their device. The whole conversation is saved here with status 'deleted'.
        // The device still removes its copy either way, so a failure here only tells the app the chat was not saved.
        const b = await body(req, 262144);
        await limit(`chat-delete-ip:${chatClientIp(req)}`, 120, 86400000);
        const role = b.role === "seller" ? ("seller" as const) : ("buyer" as const);
        const messages = Array.isArray(b.messages)
          ? (b.messages as { from?: unknown; text?: unknown }[]).filter((m) => m && typeof m === "object").map((m) => ({ from: String(m.from), text: typeof m.text === "string" ? m.text : "" }))
          : [];
        const who = await session().then((s) => s.user.id, () => "");
        const saved = await recordDeletedAiraaChat(database, { userId: who, role, messages }).catch(() => null);
        if (saved === null) fail("The chat could not be saved. It was removed from this device.", 500);
        return json({ saved });
      }
      if (path === "photo" && req.method === "GET") {
        // Public, like listings: only the picture of a published listing, including sold and rented ones, which buyers can still browse.
        const propertyId = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(propertyId))
          fail("Property not found.", 404);
        const [row] = await recordRows<PropertyRow>(database, `WHERE id=? AND ${listedWhere}`, [propertyId]);
        const payload = row ? JSON.parse(row.payload) : {};
        // ?i=N asks for the Nth photo of the listing (0 to 7); without it, the cover.
        const position = Number(url.searchParams.get("i"));
        const chosen =
          Number.isInteger(position) &&
          position >= 0 &&
          position < 8 &&
          Array.isArray(payload.photos) &&
          typeof payload.photos[position] === "string"
            ? payload.photos[position]
            : payload.photo;
        if (typeof chosen === "string" && cloudinaryPhotoPattern.test(chosen))
          return new Response(null, {
            status: 302,
            headers: {
              ...headers,
              Location: sizedPhoto(chosen),
              "Cache-Control": "public, max-age=3600",
            },
          });
        const photo = photoOf({ photo: chosen });
        if (!photo) fail("Photo not found.", 404);
        const comma = photo!.indexOf(","),
          type = photo!.slice(5, photo!.indexOf(";"));
        const binary = atob(photo!.slice(comma + 1)),
          bytes = new Uint8Array(binary.length);
        for (let n = 0; n < binary.length; n++) bytes[n] = binary.charCodeAt(n);
        return new Response(bytes, {
          headers: {
            ...headers,
            "Content-Type": type,
            "Cache-Control": "public, max-age=86400",
            "Cross-Origin-Resource-Policy": "cross-origin",
          },
        });
      }
      if (path === "video" && req.method === "GET") {
        // Videos stored on the server are public by their unguessable address, like Cloudinary links. Range requests let phones seek and stream.
        const token = /^([a-f0-9]{32})\.(mp4|webm|mov)$/.exec(
          url.searchParams.get("token") || "",
        );
        const bucket = options.documents?.bucket;
        if (!token || !bucket) fail("Video not found.", 404);
        const stored = await bucket!.get(videoKey(token![1], token![2]));
        if (!stored) fail("Video not found.", 404);
        const bytes = new Uint8Array(await stored!.arrayBuffer()),
          type = videoTypes[token![2]];
        const media = {
          ...headers,
          "Content-Type": type,
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=86400",
          "Cross-Origin-Resource-Policy": "cross-origin",
        };
        const range = /^bytes=(\d*)-(\d*)$/.exec(
          req.headers.get("range") || "",
        );
        if (range && (range[1] || range[2])) {
          let start = range[1]
              ? Number(range[1])
              : Math.max(0, bytes.length - Number(range[2])),
            end =
              range[1] && range[2]
                ? Math.min(Number(range[2]), bytes.length - 1)
                : bytes.length - 1;
          if (start >= bytes.length || start > end)
            return new Response(null, {
              status: 416,
              headers: { ...media, "Content-Range": `bytes */${bytes.length}` },
            });
          return new Response(bytes.slice(start, end + 1), {
            status: 206,
            headers: {
              ...media,
              "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
              "Content-Length": String(end - start + 1),
            },
          });
        }
        return new Response(bytes, {
          headers: { ...media, "Content-Length": String(bytes.length) },
        });
      }
      if (path === "landmarks" && req.method === "GET") {
        // Public, like listings, but only for a published listing with a confirmed pin, so it cannot be used to search arbitrary places.
        const propertyId = url.searchParams.get("id") || "",
          radius = Number(url.searchParams.get("radius"));
        if (
          !/^[A-Za-z0-9_-]{1,100}$/.test(propertyId) ||
          !(landmarkRadii as readonly number[]).includes(radius)
        )
          fail("Choose a listing and a distance of 1000, 3000 or 5000 metres.");
        const property = await database
          .prepare(
            `SELECT id,workspace_id,payload FROM seller_records WHERE id=? AND ${publicWhere}`,
          )
          .bind(propertyId)
          .first<PropertyRow>();
        if (!property) fail("Property not found.", 404);
        const p = JSON.parse(property!.payload),
          lat = Number(p.lat),
          lon = Number(p.lon);
        if (
          p.geoConfirmed !== true ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          Math.abs(lat) > 85 ||
          Math.abs(lon) > 180
        )
          fail("This listing has no confirmed location.", 404);
        const cacheId = `lm_${propertyId}_${radius}`;
        const stored = await database
          .prepare(
            "SELECT payload FROM seller_records WHERE id=? AND kind='landmarks'",
          )
          .bind(cacheId)
          .first<{ payload: string }>();
        if (stored) {
          const saved = JSON.parse(stored.payload);
          // A moved pin or an old copy is fetched again.
          if (
            saved.lat === lat &&
            saved.lon === lon &&
            now - Date.parse(saved.fetchedAt) < landmarkMaxAge
          )
            return json({
              places: saved.places,
              source: saved.source,
              fetchedAt: saved.fetchedAt,
              cached: true,
            });
        }
        if ((landmarkFailures.get(cacheId) || 0) > now)
          fail(
            "The free map data services are busy. Try again in a minute.",
            503,
          );
        let result;
        try {
          result = await fetchLandmarks(lat, lon, radius);
        } catch (error) {
          landmarkFailures.set(cacheId, now + 120000);
          throw error;
        }
        landmarkFailures.delete(cacheId);
        const fetchedAt = new Date(now).toISOString(),
          record = {
            lat,
            lon,
            radius,
            fetchedAt,
            source: result.source,
            places: result.places.slice(0, 400),
          };
        await database
          .prepare(
            "INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,'landmarks',?,1,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated",
          )
          .bind(
            cacheId,
            property!.workspace_id,
            JSON.stringify(record),
            fetchedAt,
            fetchedAt,
          )
          .run();
        return json({
          places: record.places,
          source: record.source,
          fetchedAt,
          cached: false,
        });
      }
      if (path.startsWith("court/") && req.method === "GET") {
        // One court case by its CNR number (eCourtsIndia), for a signed-in buyer or seller. A kept answer is free; only new
        // ones count against the limits: 10 a day per person, and COURT_CASE_DAILY_LIMIT (default 30) for everyone.
        const key = options.court?.key ?? ecourtsKey();
        if (path === "court/status") return json({ enabled: !!key });
        if (!["court/case", "court/search"].includes(path)) fail("Not found.", 404);
        if (!key) fail("Court case lookup is not set up on this server.", 503);
        const seller = req.headers.get("authorization")
          ? null
          : await options.seller?.();
        const person = seller
          ? `seller:${seller.userId}`
          : `buyer:${(await session()).user.id}`;
        // Answers carry people's names, so kept ones past their day are removed with each new lookup.
        const clearOld = () =>
          database
            .prepare("DELETE FROM seller_records WHERE kind='register' AND workspace_id='register-cache' AND (payload LIKE '{\"key\":\"court-case:%' OR payload LIKE '{\"key\":\"court-search:%') AND updated<?")
            .bind(new Date(now - 86400000).toISOString())
            .run();
        if (path === "court/search") {
          const by = courtSearchKinds.find((x) => x.value === url.searchParams.get("by"))?.value;
          const words = (url.searchParams.get("words") || "").trim().replace(/\s+/g, " ");
          const state = url.searchParams.get("state") || "";
          if (!by) fail("Choose what to search by.");
          if (words.length < 3 || words.length > 80) fail("Enter 3 to 80 letters to search for.");
          if (state && !/^[A-Z]{2}$/.test(state)) fail("Unknown state.");
          // The kept answer is filed under a hash, so the searched words are not stored.
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${by}:${state}:${words.toLowerCase()}`));
          const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
          const found = await registerCache(database, now)(
            `court-search:v2:${hash}`,
            86400000,
            async () => {
              await limit(`court-search:${person}`, 10, 86400000);
              const most = Number(process.env.COURT_CASE_DAILY_LIMIT || 30);
              await limit("court-case-all", Number.isInteger(most) && most >= 0 ? most : 30, 86400000);
              const found = await ecourtsSearch(by!, words, state, { key, fetcher: options.court?.fetcher });
              await clearOld();
              return found;
            },
          );
          return json({ ...found.data, fetchedAt: found.fetchedAt });
        }
        const cnr = courtCnr(url.searchParams.get("cnr") || "");
        if (!cnr)
          fail("Enter the 16-character CNR number, such as APGN010001232024.");
        const result = await registerCache(database, now)(
          `court-case:v3:${cnr}`,
          86400000,
          async () => {
            await limit(`court-case:${person}`, 10, 86400000);
            const most = Number(process.env.COURT_CASE_DAILY_LIMIT || 30);
            await limit(
              "court-case-all",
              Number.isInteger(most) && most >= 0 ? most : 30,
              86400000,
            );
            const found = await ecourtsCase(cnr, { key, fetcher: options.court?.fetcher });
            await clearOld();
            return found;
          },
        );
        return json({ ...result.data, fetchedAt: result.fetchedAt });
      }
      if (path.startsWith("register/") && req.method === "GET") {
        // Government records from India Property Register. The key never leaves the server; buyers only get trimmed, cached answers.
        const register = {
          key: options.register?.key ?? iprKey(),
          fetcher: options.register?.fetcher,
        };
        if (path === "register/status")
          return json({ enabled: !!register.key });
        if (!register.key)
          fail("Government records are not set up on this server.", 503);
        await limit(
          `register-ip:${chatClientIp(req)}`,
          120,
        );
        // A signed-in buyer pays coins for each government record view that reaches India Property Register. A kept answer is free,
        // and the coins come back if the lookup fails. Sellers (who have no buyer token) and anonymous visitors are not charged here.
        const viewer = req.headers.get("authorization") ? (await session()).user.id : "";
        // Parts of one view run side by side: they share a single charge, which comes back only if none of them got an answer.
        let viewCharge: Promise<boolean> | null = null,
          viewsRunning = 0,
          viewAnswered = false;
        const callPaid = async (
          route: string,
          params: Record<string, string | number | undefined> = {},
          method: "GET" | "POST" = "GET",
        ) => {
          if (!viewer) return iprCall(route, params, { ...register, method });
          viewCharge ??= spendCoins(database, viewer, COIN_COSTS.registerView, "register-view", path);
          viewsRunning++;
          let paid = false;
          try {
            paid = await viewCharge;
            if (!paid)
              fail(`Each government record view costs ${COIN_COSTS.registerView} coins. Top up in the Wallet to view this record.`, 402);
            const answer = await iprCall(route, params, { ...register, method });
            viewAnswered = true;
            return answer;
          } catch (error) {
            // A "nothing found" answer (404) was paid for by India Property Register, so it is not refunded.
            if (paid && (error as { status?: number })?.status === 404) viewAnswered = true;
            throw error;
          } finally {
            viewsRunning--;
            if (!viewsRunning && !viewAnswered) {
              viewCharge = null;
              if (paid) await refundCoins(database, viewer, COIN_COSTS.registerView, path);
            }
          }
        };
        const call = (
          route: string,
          params: Record<string, string | number | undefined> = {},
        ) => callPaid(route, params);
        const cached = registerCache(database, now);
        const missing = <T>(load: () => Promise<T>) =>
          load().catch((error: { status?: number }) => {
            if (error?.status === 404) return null;
            throw error;
          });
        // The list of a state's districts answers most lookups with one call a month; only a town that is not a district needs a search.
        async function district(name: string, state: number) {
          if (name.length < 3) return null;
          const list = (
            await cached(`districts:${state}`, 30 * registerDay, async () =>
              iprDistricts(await call(`/state/${state}/districts`)),
            )
          ).data;
          const known = iprPickDistrict(list, name);
          if (known) return known;
          const parent = (
            await cached(
              `town:${state}:${name.toLowerCase()}`,
              30 * registerDay,
              async () =>
                iprDistrictOf(
                  await call("/search", { q: name, limit: 50 }),
                  name,
                  state,
                ) || null,
            )
          ).data;
          return (parent && iprPickDistrict(list, parent)) || null;
        }
        if (path === "register/auctions") {
          // Upcoming bank and government auctions in the district of a place anywhere in India, or in the whole state when it has no district.
          // A city with published listings is in their state; any other place is searched for.
          const city = text(url.searchParams.get("city") ?? "", "City", 80, 3),
            near = (await publishedRows(5000))
              .map((r) => JSON.parse(r.payload))
              .find(
                (r) =>
                  String(r.city || "").toLowerCase() === city.toLowerCase(),
              );
          const spot = near
            ? { state: iprStateOf(near), district: city }
            : iprStateCode(city)
              ? { state: iprStateCode(city) }
              : (
                  await cached(
                    `place:${city.toLowerCase()}`,
                    30 * registerDay,
                    async () =>
                      iprLocate(
                        await call("/search", { q: city, limit: 50 }),
                        city,
                      ) || null,
                  )
                ).data;
          const state = spot?.state;
          if (!state)
            return json({ auctions: [], area: city, source: registerSource });
          const area = spot.district
            ? await district(spot.district, state)
            : null;
          const result = await cached(
            `auctions:${area ? `d${area.lgd}` : `s${state}`}`,
            registerDay / 2,
            async () =>
              iprAuctions(
                await call("/auctions", {
                  ...(area ? { district: area.lgd } : { state }),
                  upcoming: 1,
                  sort: "auction_date",
                }),
              ),
          );
          return json({
            auctions: result.data,
            area: [area?.name, iprStateNames[state]].filter(Boolean).join(", "),
            fetchedAt: result.fetchedAt,
            source: registerSource,
          });
        }
        // Checks of any plot or record need a signed-in buyer or seller, and share these daily limits because new answers are paid for.
        async function checker() {
          const seller = req.headers.get("authorization")
            ? null
            : await options.seller?.();
          const person = seller
            ? `seller:${seller.userId}`
            : `buyer:${(await session()).user.id}`;
          return async () => {
            await limit(`register-legal:${person}`, 20, registerDay);
            const most = Number(process.env.LEGAL_CHECK_DAILY_LIMIT || 50);
            await limit(
              "register-legal-all",
              Number.isInteger(most) && most >= 0 ? most : 50,
              registerDay,
            );
          };
        }
        if (path === "register/lookup") {
          // One RERA agent, building plan, property-tax record or a city's housing societies: up to ₹0.80 each.
          const count = await checker(),
            kind = url.searchParams.get("kind") || "",
            number = (url.searchParams.get("number") || "").trim(),
            state = iprStateCode(url.searchParams.get("state"));
          if (!["agent", "building", "tax", "society"].includes(kind))
            fail("Choose what to check.");
          if (!state) fail("Choose a state.");
          if (kind === "society") {
            if (!/^[A-Za-z][A-Za-z .()'-]{2,79}$/.test(number))
              fail("Enter the city name in English.");
          } else if (
            !/^[A-Za-z0-9][A-Za-z0-9/\-. _()&,:]{2,119}$/.test(number) ||
            !/\d/.test(number)
          )
            fail("Enter a valid number.");
          await count();
          return json(
            await recordLookup(
              { kind: kind as LookupKind, state: state!, number },
              { call, cached, now },
            ),
          );
        }
        if (path === "register/tool") {
          // Any India Property Register tool (frontend/shared/register-tools.ts) for a signed-in buyer or seller. Only answers that are
          // not already kept count against the limits: 60 a day per person, and REGISTER_TOOLS_DAILY_LIMIT (default 300) for everyone.
          const seller = req.headers.get("authorization")
            ? null
            : await options.seller?.();
          const person = seller
            ? `seller:${seller.userId}`
            : `buyer:${(await session()).user.id}`;
          const roles = seller
            ? (
                await database
                  .prepare("SELECT role FROM seller_members WHERE user_id=?")
                  .bind(seller.userId)
                  .all<{ role: string }>()
              ).results
            : [];
          const most = Number(process.env.REGISTER_TOOLS_DAILY_LIMIT || 300);
          // A buyer's Legal page records are charged once each (lib/record-views.ts) instead of per lookup: a record
          // already paid for opens free, and a kept answer someone else looked up is still charged.
          const toolId = url.searchParams.get("tool") || "",
            // A plot report's village map (outlines only) and its district, mandal and village lists are free.
            browsing = (url.searchParams.get("view") === "plot-map" && toolId === "village-plots" &&
              !url.searchParams.get("plot")?.trim() && !!url.searchParams.get("geometry")) ||
              (url.searchParams.get("view") === "places" && ["districts", "tehsils", "tehsil-villages"].includes(toolId)),
            tile = viewer && !browsing ? recordTile(toolId, url.searchParams.get("view")) : "",
            key = tile ? recordKey(tile, url.searchParams) : "",
            plotId = toolId === "plot" ? url.searchParams.get("ipr_id") || "" : "";
          const owned = !!tile && ((await ownsRecord(database, viewer, key))
            || (!!plotId && (await ownsRecord(database, viewer, plotKey(tile, plotId)))));
          const cost = tile ? recordCost(tile) : 0;
          const short = `Each record costs ${cost} coins. Top up in the Wallet to view this record.`;
          // Checked before the lookup, so a paid call is not made for a buyer who cannot pay for it.
          if (tile && !owned && (await coinBalance(database, viewer)) < cost) fail(short, 402);
          const answer = await runTool(
            toolId,
            url.searchParams,
            {
              call: (route, params = {}, method = "GET") =>
                tile || browsing ? iprCall(route, params, { ...register, method }) : callPaid(route, params, method),
              cached,
              count: async () => {
                await limit(`register-tool:${person}`, 60, registerDay);
                await limit(
                  "register-tool-all",
                  Number.isInteger(most) && most >= 0 ? most : 300,
                  registerDay,
                );
              },
            },
            { sellerAdmin: roles.some((r) => isAdmin(r.role)) },
          );
          const data = answer.data as { note?: unknown; matches?: unknown } | null | undefined;
          // Nothing found, a list of places to choose from, and another survey number offered instead (see toolOnlyPlot) are
          // not charged. Other answers carry explanatory notes of their own and are charged as usual.
          const offered = toolId === "village-plots" && /has no land record of its own/.test(String(data?.note || ""));
          if (tile && !owned && !answer.choices && !offered && recordFound(data)) {
            if (!(await buyRecord(database, viewer, key, tile))) fail(short, 402);
            // The full record of a plot found by this search is part of the same record.
            if (toolId === "village-plots" && url.searchParams.get("plot")?.trim() && Array.isArray(data?.matches))
              for (const match of data.matches as { ipr_id?: unknown }[])
                if (typeof match?.ipr_id === "string") await keepRecord(database, viewer, plotKey(tile, match.ipr_id));
          }
          if (tile === "property-history" && data && typeof data === "object") {
            const view = await historyView(database, viewer, key, data as Record<string, unknown>, url.searchParams.get("unlock") || "", !url.searchParams.get("view"));
            if (view.short) fail(short, 402);
            return json({ ...answer, data: view.data, locked: view.locked });
          }
          if (tile === "court-cases" && toolId === "plot" && data && typeof data === "object")
            return json({ ...answer, data: casesOnly(data as Record<string, unknown>) });
          return json(answer);
        }
        if (path === "register/legal") {
          // The full legal check: each new one costs up to about ₹2.40.
          const count = await checker();
          const value = (name: string) =>
            (url.searchParams.get(name) || "").trim();
          const state = iprStateCode(value("state")),
            survey = value("survey"),
            rera = value("rera"),
            lgd = value("lgd");
          if (!state) fail("Choose a state.");
          if (!/^[A-Za-z][A-Za-z .()'-]{2,79}$/.test(value("village")))
            fail("Enter the revenue village name in English.");
          if (survey && !/^[A-Za-z0-9][A-Za-z0-9/\-. *]{0,39}$/.test(survey))
            fail("Enter one survey number, such as 123/2A.");
          if (rera && !/^[A-Za-z0-9][A-Za-z0-9/\-. _()&,:]{3,119}$/.test(rera))
            fail("Enter a valid RERA number.");
          if (lgd && !/^\d{1,9}$/.test(lgd)) fail("Choose a village.");
          await count();
          return json(
            await legalCheck(
              {
                state: state!,
                village: value("village"),
                lgd: lgd ? Number(lgd) : undefined,
                survey: survey || undefined,
                rera: rera || undefined,
              },
              { call, cached },
            ),
          );
        }
        // The other records belong to one published listing, so they cannot be used to look up arbitrary land.
        const propertyId = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(propertyId))
          fail("Property not found.", 404);
        const row =
          (await database
            .prepare(
              `SELECT id,workspace_id,payload,updated FROM seller_records WHERE id=? AND ${publicWhere}`,
            )
            .bind(propertyId)
            .first<PropertyRow>()) ||
          (await publishedRows(5000)).find((r) => r.id === propertyId);
        if (!row) fail("Property not found.", 404);
        const p = listing(row!, url.origin),
          raw = JSON.parse(row!.payload);
        const listed = iprStateOf({
          state: raw.state,
          city: p.city,
          district: p.district,
          locality: p.locality,
        });
        if (!listed)
          fail("Government records are not available for this listing's state.", 404);
        const state = listed!;
        async function village(): Promise<IprVillage | null> {
          const q = String(p.locality || p.city || "").trim();
          return (
            await cached(
              `village:${state}:${q}:${p.mandal || ""}:${p.district || ""}`.toLowerCase(),
              30 * registerDay,
              async () =>
                q.length >= 3
                  ? iprPickVillage(
                      iprVillages(await call("/search", { q, limit: 50 })),
                      {
                        locality: p.locality,
                        mandal: p.mandal,
                        district: p.district,
                        city: p.city,
                      },
                      state,
                    ) || null
                  : null,
            )
          ).data;
        }
        if (path === "register/rera") {
          const regNo = String(p.insights?.rera ?? "").trim();
          if (!/^[A-Za-z0-9][A-Za-z0-9/\-. _()&,:]{3,119}$/.test(regNo))
            fail("This listing has no RERA number.", 404);
          const result = await cached(
            `rera:${state}:${regNo.toUpperCase()}`,
            7 * registerDay,
            () =>
              missing(async () =>
                iprRera(
                  await call("/rera/project", { state, reg_no: regNo }),
                  regNo,
                ),
              ),
          );
          // project null: the number was not found in the state's RERA register.
          return json({
            regNo,
            project: result.data,
            state: iprStateNames[state],
            fetchedAt: result.fetchedAt,
            source: registerSource,
          });
        }
        if (path === "register/restricted") {
          // Whether the listed survey number is on a restricted list (such as Section 22A). One paid call a week for each village.
          const survey = String(p.survey || "").trim();
          if (!/\d/.test(survey) || survey.length > 80)
            fail("The seller has not given a survey number for this listing.", 404);
          const place = await village(),
            plain = (s: unknown) =>
              String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
          // Many villages share a name, and a warning about the wrong one would harm the seller, so the mandal or district must match too.
          const sure =
            place &&
            ((plain(place.tehsil) && plain(place.tehsil) === plain(p.mandal)) ||
              (plain(place.district) &&
                [p.district, p.city].some(
                  (x) => plain(x) === plain(place.district),
                )));
          const layers = sure
            ? await cached(`legal-layers:${place!.lgd}`, 7 * registerDay, () =>
                legalMissing(async () =>
                  readLayers(await call(`/village/${place!.lgd}/layers`)),
                ),
              )
            : null;
          return json({
            survey,
            village: sure ? place!.name : null,
            entries: restrictedFor(layers?.data || null, survey),
            listed: layers?.data?.restricted.length || 0,
            fetchedAt: layers?.fetchedAt,
            source: registerSource,
          });
        }
        if (path === "register/rates") {
          const place = await village();
          if (place) {
            const rates = await cached(
              `rates:v${place.lgd}`,
              30 * registerDay,
              () =>
                missing(async () =>
                  iprRates(await call(`/village/${place.lgd}/rates`)),
                ),
            );
            if (rates.data?.length)
              return json({
                level: "village",
                place: place.name,
                rates: rates.data,
                fetchedAt: rates.fetchedAt,
                source: registerSource,
              });
          }
          const area = place?.districtLgd
            ? { lgd: place.districtLgd, name: place.district || "" }
            : await district(
                String(place?.district || p.district || p.city || ""),
                state,
              );
          if (!area)
            return json({
              level: null,
              place: null,
              rates: [],
              source: registerSource,
            });
          const rates = await cached(
            `rates:d${area.lgd}`,
            30 * registerDay,
            () =>
              missing(async () =>
                iprRates(await call(`/district/${area.lgd}/rates`)),
              ),
          );
          return json({
            level: "district",
            place: area.name,
            rates: rates.data || [],
            fetchedAt: rates.fetchedAt,
            source: registerSource,
          });
        }
        // The land record of this listing's own survey number, kept for a day. `count` runs before a lookup.
        async function landRecord(count: () => Promise<void>) {
          const survey = String(p.survey || "").trim();
          if (!/^[A-Za-z0-9][A-Za-z0-9/\-. *]{0,39}$/.test(survey))
            fail(
              "The seller has not given a survey number for this listing.",
              404,
            );
          const place = await village();
          if (!place)
            fail(
              "This listing's village could not be matched in the land records.",
              404,
            );
          await count();
          const result = await cached(
            `land:${place!.lgd}:${survey.toUpperCase()}`,
            registerDay,
            () =>
              missing(async () => {
                const plotId = iprPickPlot(
                  await call(`/village/${place!.lgd}/plots`, { plot: survey }),
                  survey,
                );
                return plotId
                  ? iprLand(await call(`/plot/${plotId}`), survey, place!.name)
                  : null;
              }),
          );
          return { survey, village: place!.name, result };
        }
        if (path === "register/land") {
          // Owner names are personal data: only signed-in buyers, only for this listing's own survey number, at most 20 a day.
          const { user } = await session();
          const { survey, village: name, result } = await landRecord(() =>
            limit(`register-land:${user.id}`, 20, registerDay),
          );
          return json({
            survey,
            village: name,
            record: result.data,
            fetchedAt: result.fetchedAt,
            source: registerSource,
          });
        }
        if (path === "register/verify-seller") {
          // Whether a name matches an owner of this listing's plot. Only the verdict is returned, never the owners' names, and at most
          // 10 names a day per buyer, so it cannot be used to guess who owns land.
          const { user } = await session();
          const name = (url.searchParams.get("name") || "").trim();
          if (!/^[A-Za-z][A-Za-z .'-]{2,79}$/.test(name))
            fail("Enter the seller's name in English letters, as on their ID.");
          const { survey, village: place, result } = await landRecord(
            async () => {
              await limit(`register-verify:${user.id}`, 10, registerDay);
            },
          );
          const holders = result.data?.holders.map((h) => h.name) || [];
          return json({
            result: result.data ? iprNameMatch(name, holders) : "norecord",
            survey,
            village: place,
            owners: holders.length,
            fetchedAt: result.fetchedAt,
            source: registerSource,
          });
        }
        if (path === "register/report") {
          // The full government report of one listing: every record India Property Register has for its plot, village and district,
          // in one answer. Each part runs through the same tool runner as "All government records", so people's names and contacts
          // are removed and answers are kept. A signed-in buyer can open 5 new reports a day; paid parts also count against the
          // "All government records" limits.
          const { user } = await session();
          await limit(`register-report:${user.id}`, 5, registerDay);
          const most = Number(process.env.REGISTER_TOOLS_DAILY_LIMIT || 300);
          const tools = {
            call: (route: string, params: Record<string, string | number | undefined> = {}, method: "GET" | "POST" = "GET") =>
              callPaid(route, params, method),
            cached,
            count: async () => {
              await limit(`register-tool:buyer:${user.id}`, 60, registerDay);
              await limit("register-tool-all", Number.isInteger(most) && most >= 0 ? most : 300, registerDay);
            },
          };
          const place = await village();
          const area = place?.districtLgd
            ? { lgd: place.districtLgd, name: place.district || "" }
            : await district(String(place?.district || p.district || p.city || ""), state).catch(() => null);
          const stateName = iprStateNames[state];
          const reraNo = String(p.insights?.rera ?? "").trim();
          type Part = { id: string; title: string; data?: unknown; error?: string; fetchedAt?: string };
          const part = async (id: string, title: string, tool: string, query: Record<string, string>): Promise<Part> => {
            try {
              const answer = await runTool(tool, new URLSearchParams({ state: stateName, ...query }), tools, { sellerAdmin: false });
              // "answer_part" is the API's paging note: not a record, so it is left out of the report.
              const data = answer.data && typeof answer.data === "object" && !Array.isArray(answer.data)
                ? Object.fromEntries(Object.entries(answer.data).filter(([k]) => k !== "answer_part"))
                : answer.data;
              return data == null ? { id, title, error: "No record found." } : { id, title, data, fetchedAt: answer.fetchedAt };
            } catch (error) {
              const e = error as { status?: number; message?: string };
              if (e.status === 429) throw error; // Over a daily limit: say so instead of a half-empty report.
              return { id, title, error: e.status === 404 ? "No record found." : e.message || "Could not be loaded." };
            }
          };
          const village_code = place ? String(place.lgd) : "",
            district_code = area ? String(area.lgd) : "";
          const jobs: Promise<Part>[] = [];
          if (village_code) {
            jobs.push(part("village", "Village", "village", { lgd_code: village_code, geometry: "1" }));
            jobs.push(part("layers", "Restricted and planning lists", "village-layers", { lgd_code: village_code }));
            jobs.push(part("rates", "Government land rates", "village-rates", { lgd_code: village_code }));
            jobs.push(part("mutations", "Recent land transfers (mutations) in the village", "village-mutations", { lgd_code: village_code }));
            jobs.push(part("cases", "Revenue court cases in the village", "village-cases", { lgd_code: village_code }));
            jobs.push(part("houses", "Village house-tax register", "village-houses", { lgd_code: village_code }));
            // Projects of the listing's own village, not the whole district (a city district has thousands).
            jobs.push(part("rera-projects", "RERA projects in the village", "rera-projects", { district_code, village: village_code }));
          }
          if (district_code) {
            if (!village_code) {
              jobs.push(part("rates", "Government land rates", "district-rates", { district_code }));
              jobs.push(part("rera-projects", "RERA projects in the district", "rera-projects", { district_code }));
            }
            jobs.push(part("acquisitions", "Land acquisition notices in the district", "acquisitions", { district_code }));
            jobs.push(part("auctions", "Upcoming auctions in the district", "auctions", { district_code, upcoming: "1" }));
          }
          jobs.push(part("plans", "Master plans and zoning in the state", "plan-documents", {}));
          jobs.push(part("sources", "Official sources to check these records", "sources", {}));
          // What the map holds at the listing's pin, when the seller confirmed the pin.
          // (latitude and longitude are only set for a confirmed pin.)
          if (p.latitude !== undefined && p.longitude !== undefined)
            jobs.push(part("locate", "What the land map shows at this listing's pin", "locate", { lat: p.latitude.toFixed(6), lon: p.longitude.toFixed(6) }));
          if (/^[A-Za-z0-9][A-Za-z0-9/\-. _()&,:]{3,119}$/.test(reraNo))
            jobs.push(part("rera", "This listing's RERA registration", "rera-project", { reg_no: reraNo }));
          // The plot's own land record, without names (they are on "View land record").
          if (/\d/.test(String(p.survey || "")) && place)
            jobs.push(
              landRecord(tools.count)
                .then(({ result }) => ({ id: "land", title: `Land record of survey no. ${p.survey}`, data: toolRedact(result.data), fetchedAt: result.fetchedAt }))
                .catch((error: { status?: number; message?: string }) => {
                  if (error.status === 429) throw error;
                  return { id: "land", title: `Land record of survey no. ${p.survey}`, error: error.message || "Could not be loaded." };
                }),
            );
          const parts = await Promise.all(jobs);
          const order = ["land", "rera", "locate", "layers", "acquisitions", "rates", "cases", "mutations", "village", "houses", "rera-projects", "auctions", "plans", "sources"];
          parts.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
          return json({
            title: p.title,
            place: [place?.name, place?.tehsil, area?.name || place?.district, stateName].filter(Boolean).join(", "),
            matched: !!place,
            parts,
            source: registerSource,
          });
        }
        fail("Not found.", 404);
      }
      if (path === "auth/account" && req.method === "POST") {
        // Lets a signed-in iSmart Realty buyer account use enquiries without a second sign-in. The account service vouches for the token;
        // the buyer record is keyed by the account id (never by email), so nobody can claim another person's buyer data by registering their email.
        await limit(
          `auth-ip:${chatClientIp(req)}`,
          50,
        );
        const b = await body(req),
          token = typeof b.accessToken === "string" ? b.accessToken : "";
        if (!options.accountApi)
          fail("Account sign-in is not available on this server.", 503);
        if (!token || token.length > 4000)
          fail("Sign in to your iSmart Realty account again.", 401);
        let account:
          | { id?: string; email?: string; name?: string; role?: string }
          | undefined;
        try {
          const response = await fetch(`${options.accountApi}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(8000),
          });
          if (response.status === 401)
            fail("Sign in to your iSmart Realty account again.", 401);
          if (!response.ok) throw new Error("account service");
          account = ((await response.json()) as { user?: typeof account }).user;
        } catch (error) {
          if ((error as { status?: number }).status) throw error;
          fail("The account service did not answer. Try again.", 502);
        }
        if (!account?.id || !account.email) fail("Invalid account.", 401);
        if (account!.role !== "BUYER")
          fail("Seller accounts use Seller Studio.", 403);
        const accountId = account!.id as string,
          email = (account!.email as string).toLowerCase().slice(0, 254),
          name = String(account!.name || email.split("@")[0]).slice(0, 100);
        let linked = await database
          .prepare("SELECT id,email,name FROM buyer_users WHERE id=?")
          .bind(accountId)
          .first<User>();
        if (!linked) {
          const salt = random(),
            unusable = await passwordHash(random(), salt),
            created = new Date(now).toISOString();
          const insert = (address: string) =>
            database
              .prepare(
                "INSERT OR IGNORE INTO buyer_users(id,email,name,password_hash,salt,created) VALUES(?,?,?,?,?,?)",
              )
              .bind(accountId, address, name, unusable, salt, created)
              .run();
          // If an older Buyer workspace account already uses this email, keep it separate and use a placeholder address.
          if (!(await insert(email)).meta.changes)
            await insert(`${accountId}@accounts.agentmart.invalid`);
          linked = await database
            .prepare("SELECT id,email,name FROM buyer_users WHERE id=?")
            .bind(accountId)
            .first<User>();
        }
        if (!linked) fail("Could not link your account.", 500);
        return json(await issue(linked!));
      }
      const { user, hash } = await session();
      if (path === "property-interest" && req.method === "POST") {
        const input = await body(req),
          propertyId = text(input.propertyId, "Property ID", 100);
        const property = await database
          .prepare(
            "SELECT payload FROM seller_records WHERE id=? AND " + publicWhere,
          )
          .bind(propertyId)
          .first<{ payload: string }>();
        if (!property) fail("Property is not published.", 404);
        await recordListingInterest(
          database,
          user.id,
          JSON.parse(property!.payload),
        );
        // Opening a published property counts as one view for its seller (once per buyer per 30 minutes).
        // A counted view also becomes a notice for the seller ("A buyer opened ...").
        const counted = await recordPropertyView(database, propertyId, user.id).catch(() => false);
        if (counted)
          await recordSellerActivity(database, { propertyId, buyerId: user.id, kind: "view" }).catch(() => undefined);
        return json({ ok: true });
      }
      if (path === "listing-alert-preferences" && req.method === "PUT") {
        const input = await body(req);
        await saveListingAlertPreferences(database, user.id, input);
        // Newer apps also send switches for saved searches, price drops and visit reminders; older apps leave them on.
        if (input.savedSearches !== undefined || input.priceDrops !== undefined || input.visitReminders !== undefined)
          await saveEventPreferences(database, user.id, input);
        return json({ ok: true });
      }
      if (path === "saved-searches" && req.method === "GET")
        return json({ searches: await listSavedSearches(database, user.id) });
      if (path === "saved-searches" && req.method === "POST") {
        await limit(`saved-search:${user.id}`, 30);
        return json({ search: await createSavedSearch(database, user.id, await body(req)) }, 201);
      }
      const savedSearch = path.match(/^saved-searches\/([A-Za-z0-9_-]{1,100})$/);
      if (savedSearch && req.method === "PUT") {
        await updateSavedSearch(database, user.id, savedSearch[1], await body(req));
        return json({ ok: true });
      }
      if (savedSearch && req.method === "DELETE") {
        await deleteSavedSearch(database, user.id, savedSearch[1]);
        return json({ ok: true });
      }
      if (path === "push-device" && req.method === "POST") {
        const input = await body(req),
          token = text(input.token, "Push token", 200);
        if (!/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/.test(token))
          fail("Invalid Expo push token.");
        await ensureListingAlerts(database);
        if (input.remove === true) {
          await database.batch([
            database
              .prepare(
                "DELETE FROM buyer_push_jobs WHERE token=? AND alert_id IN (SELECT id FROM buyer_listing_alerts WHERE user_id=?)",
              )
              .bind(token, user.id),
            database
              .prepare(
                "DELETE FROM buyer_push_devices WHERE token=? AND user_id=?",
              )
              .bind(token, user.id),
          ]);
        } else {
          // A phone belongs to only its currently signed-in buyer.
          await database.batch([
            database
              .prepare(
                "DELETE FROM buyer_push_jobs WHERE token=? AND alert_id IN (SELECT id FROM buyer_listing_alerts WHERE user_id<>?)",
              )
              .bind(token, user.id),
            database
              .prepare(
                "INSERT INTO buyer_push_devices(token,user_id,session_hash) VALUES(?,?,?) ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,session_hash=excluded.session_hash",
              )
              .bind(token, user.id, hash),
          ]);
        }
        return json({ ok: true });
      }
      if (path === "listing-alerts" && req.method === "GET") {
        await ensureListingAlerts(database);
        const alerts = await database
          .prepare(
            "SELECT a.id,a.property_id,a.title,a.body,a.created FROM buyer_listing_alerts a JOIN seller_records p ON p.id=a.property_id WHERE a.user_id=? AND p.kind='property' AND json_extract(payload,'$.published')=1 AND json_extract(payload,'$.status')='Available' ORDER BY a.created DESC LIMIT 100",
          )
          .bind(user.id)
          .all<{
            id: string;
            property_id: string;
            title: string;
            body: string;
            created: string;
          }>();
        const events = await eventAlertsFor(database, user.id).catch(() => []);
        const account = await database.prepare("SELECT created FROM buyer_users WHERE id=?").bind(user.id).first<{ created: string }>();
        return json({
          // When the buyer joined: the date of the app's welcome notification.
          joined: account?.created || "",
          alerts: [...events, ...alerts.results.map((a) => ({
            id: a.id,
            // "promotions": a new listing sent to everyone with Promotional notifications on; "listings": one matching the buyer's interests.
            kind: isPromotion(a.id) ? "promotions" : "listings",
            propertyId: a.property_id,
            title: a.title,
            body: a.body,
            at: a.created,
          }))].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
        });
      }
      if (path === "auth/me" && req.method === "GET") return json({ user });
      if (path === "contact" && req.method === "GET") {
        // The full seller mobile number is only given to a signed-in buyer, for a published listing, when they choose to contact the seller.
        const propertyId = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(propertyId))
          fail("Choose a listing.");
        const row = await database
          .prepare(
            `SELECT id,workspace_id,payload FROM seller_records WHERE id=? AND ${publicWhere}`,
          )
          .bind(propertyId)
          .first<PropertyRow>();
        if (!row) fail("Property not found.", 404);
        const p = JSON.parse(row!.payload),
          digits =
            typeof p.phone === "string" ? p.phone.replace(/\D/g, "") : "";
        if (!/^[6-9]\d{9}$/.test(digits))
          fail("The seller has not added a mobile number.", 404);
        return json({
          seller: typeof p.seller === "string" ? p.seller.slice(0, 120) : "",
          phone: digits,
        });
      }
      if (path === "auth/delete" && req.method === "POST") {
        // Deletes this buyer and everything kept for them here. Enquiries they sent stay with the seller, without their name, email or number.
        const docRows = await database
          .prepare(
            "SELECT id,kind,payload FROM seller_records WHERE kind IN ('docaccess','docview') AND json_extract(payload,'$.buyerId')=?",
          )
          .bind(user.id)
          .all<{ id: string; kind: string; payload: string }>();
        const sent = await database
          .prepare(
            "SELECT r.id,r.payload FROM buyer_enquiries b JOIN seller_records r ON r.id=b.id AND r.kind='enquiry' WHERE b.buyer_id=?",
          )
          .bind(user.id)
          .all<{ id: string; payload: string }>();
        const updated = new Date(now).toISOString();
        // Sellers' "opened" and "saved" notices and save counts no longer include this buyer.
        await forgetBuyerActivity(database, user.id);
        // Airaa conversations and the list of opened properties are kept in tables that are not linked to the account, so they are cleared here.
        await forgetAiraa(database, user.id);
        await forgetPropertyViews(database, user.id);
        await database.batch([
          // Document requests and view logs stay in the seller's records without the buyer's name or email, and any open access ends.
          ...docRows.results.map((row) =>
            database
              .prepare(
                "UPDATE seller_records SET payload=?,version=version+1,updated=? WHERE id=?",
              )
              .bind(
                JSON.stringify({
                  ...JSON.parse(row.payload),
                  buyerName: "Deleted user",
                  buyerEmail: "",
                  ...(row.kind === "docaccess"
                    ? { status: "Revoked", expiresAt: "" }
                    : {}),
                }),
                updated,
                row.id,
              ),
          ),
          ...sent.results.map((row) => {
            const p = JSON.parse(row.payload);
            return database
              .prepare(
                "UPDATE seller_records SET payload=?,version=version+1,updated=? WHERE id=? AND kind='enquiry'",
              )
              .bind(
                JSON.stringify({
                  ...p,
                  name: "Deleted user",
                  email: "",
                  phone: "",
                }),
                updated,
                row.id,
              );
          }),
          database
            .prepare("DELETE FROM buyer_enquiries WHERE buyer_id=?")
            .bind(user.id),
          database
            .prepare("DELETE FROM buyer_state WHERE user_id=?")
            .bind(user.id),
          database
            .prepare("DELETE FROM buyer_house_plans WHERE user_id=?")
            .bind(user.id),
          database
            .prepare("DELETE FROM buyer_sessions WHERE user_id=?")
            .bind(user.id),
          database.prepare("DELETE FROM buyer_users WHERE id=?").bind(user.id),
        ]);
        return json({ ok: true });
      }
      if (path === "auth/logout" && req.method === "POST") {
        await database
          .prepare("DELETE FROM buyer_sessions WHERE token_hash=?")
          .bind(hash)
          .run();
        return json({ ok: true });
      }
      if (path === "state" && req.method === "GET") {
        const row = await database
          .prepare("SELECT payload,version FROM buyer_state WHERE user_id=?")
          .bind(user.id)
          .first<{ payload: string; version: number }>();
        return json({
          ...JSON.parse(row?.payload || JSON.stringify(emptyState())),
          version: row?.version || 0,
        });
      }
      if (path === "state" && req.method === "PUT") {
        const b = await body(req),
          state = validateState(b);
        if (!Number.isInteger(b.version) || Number(b.version) < 0)
          fail("State version is required.");
        const previous = await database
          .prepare("SELECT payload FROM buyer_state WHERE user_id=? AND version=?")
          .bind(user.id, b.version)
          .first<{ payload: string }>();
        const result = await database
          .prepare(
            "UPDATE buyer_state SET payload=?,version=version+1 WHERE user_id=? AND version=?",
          )
          .bind(JSON.stringify(state), user.id, b.version)
          .run();
        if (!result.meta.changes)
          fail(
            "Your account changed on another device. Refresh before saving.",
            409,
          );
        // Newly saved properties are announced to their sellers, and the save counts on their property cards follow the shortlist.
        let before: string[] = [];
        try {
          const old = JSON.parse(previous?.payload || "{}");
          if (Array.isArray(old.saved)) before = old.saved.filter((id: unknown) => typeof id === "string");
        } catch { /* an unreadable old shortlist counts as empty */ }
        await recordShortlistChange(database, user.id, before, state.saved).catch((error) =>
          console.error("Seller save notices skipped:", error),
        );
        return json({ ...state, version: Number(b.version) + 1 });
      }
      // ---- Home Planner designs, kept in the buyer's account so they open on any device ----
      if (path === "house-plans" && req.method === "GET") {
        const rows = await database
          .prepare("SELECT id,name,version,updated FROM buyer_house_plans WHERE user_id=? ORDER BY updated DESC LIMIT 100")
          .bind(user.id)
          .all<{ id: string; name: string; version: number; updated: number }>();
        return json({ plans: rows.results.map((r) => ({ id: r.id, name: r.name, version: Number(r.version), updatedAt: new Date(Number(r.updated)).toISOString() })) });
      }
      const housePlan = path.match(/^house-plans\/([^/]+)$/);
      if (housePlan) {
        const id = decodeURIComponent(housePlan[1]);
        if (!HOUSE_PLAN_ID.test(id)) fail("Invalid plan id.");
        if (req.method === "GET") {
          const row = await database
            .prepare("SELECT name,payload,version,updated FROM buyer_house_plans WHERE user_id=? AND id=?")
            .bind(user.id, id)
            .first<{ name: string; payload: string; version: number; updated: number }>();
          if (!row) fail("Plan not found.", 404);
          const p = JSON.parse(row!.payload);
          return json({ id, name: row!.name, input: p.input, doc: p.doc ?? null, version: Number(row!.version), updatedAt: new Date(Number(row!.updated)).toISOString() });
        }
        if (req.method === "PUT") {
          // version 0 (or none) creates the plan; otherwise it must match the stored version, so two devices never overwrite each other.
          const b = await body(req, HOUSE_PLAN_BYTES), plan = validateHousePlan(b), version = b.version ?? 0;
          if (!Number.isInteger(version) || Number(version) < 0) fail("Plan version must be a whole number.");
          const payload = JSON.stringify({ input: plan.input, doc: plan.doc });
          if (!version) {
            const count = await database.prepare("SELECT COUNT(*) AS n FROM buyer_house_plans WHERE user_id=?").bind(user.id).first<{ n: number }>();
            if (Number(count?.n || 0) >= HOUSE_PLAN_LIMIT) fail(`You can keep up to ${HOUSE_PLAN_LIMIT} plans in your account. Delete one first.`, 409);
            const made = await database
              .prepare("INSERT INTO buyer_house_plans(id,user_id,name,payload,version,updated) VALUES(?,?,?,?,1,?) ON CONFLICT(user_id,id) DO NOTHING")
              .bind(id, user.id, plan.name, payload, now)
              .run();
            if (!made.meta.changes) fail("This plan was already saved from another device. Refresh before saving.", 409);
            return json({ id, name: plan.name, version: 1, updatedAt: new Date(now).toISOString() });
          }
          const changed = await database
            .prepare("UPDATE buyer_house_plans SET name=?,payload=?,version=version+1,updated=? WHERE user_id=? AND id=? AND version=?")
            .bind(plan.name, payload, now, user.id, id, version)
            .run();
          if (!changed.meta.changes) {
            const exists = await database.prepare("SELECT version FROM buyer_house_plans WHERE user_id=? AND id=?").bind(user.id, id).first();
            fail(exists ? "This plan changed on another device. Refresh before saving." : "Plan not found.", exists ? 409 : 404);
          }
          return json({ id, name: plan.name, version: Number(version) + 1, updatedAt: new Date(now).toISOString() });
        }
        if (req.method === "DELETE") {
          await database.prepare("DELETE FROM buyer_house_plans WHERE user_id=? AND id=?").bind(user.id, id).run();
          return json({ ok: true });
        }
      }
      // ---- Original documents: a buyer asks the seller team, and can only view while an approval is active. ----
      // Requests and views are seller_records rows (kind 'docaccess' / 'docview') so the seller sees who asked and who looked.
      const docStatus = (p: { status?: string; expiresAt?: string }) =>
        p.status === "Approved" && !(Date.parse(p.expiresAt || "") > now)
          ? "Expired"
          : String(p.status || "Pending");
      const accessFor = (propertyId: string) =>
        database
          .prepare(
            "SELECT id,payload FROM seller_records WHERE kind='docaccess' AND json_extract(payload,'$.propertyId')=? AND json_extract(payload,'$.buyerId')=? ORDER BY updated DESC LIMIT 1",
          )
          .bind(propertyId, user.id)
          .first<{ id: string; payload: string }>();
      const docList = (propertyId: string) =>
        database
          .prepare(
            "SELECT id,payload FROM seller_records WHERE kind='document' AND json_extract(payload,'$.propertyId')=? ORDER BY created LIMIT 30",
          )
          .bind(propertyId)
          .all<{ id: string; payload: string }>();
      const docsRoute = path.match(/^properties\/([^/]+)\/documents$/);
      if (docsRoute && req.method === "GET") {
        const property = await database
          .prepare(
            `SELECT id FROM seller_records WHERE id=? AND ${publicWhere}`,
          )
          .bind(docsRoute[1])
          .first();
        if (!property) fail("This property is no longer available.", 404);
        const [access, docs] = await Promise.all([
          accessFor(docsRoute[1]),
          docList(docsRoute[1]),
        ]);
        const p = access ? JSON.parse(access.payload) : null,
          status = p ? docStatus(p) : "none";
        const view = (row: { id: string; payload: string }) => {
          const d = JSON.parse(row.payload);
          return {
            id: row.id,
            label: String(d.label || d.filename || "Document"),
            mime: String(d.mime || ""),
            size: Number(d.size) || 0,
          };
        };
        return json({
          status,
          expiresAt: status === "Approved" ? p.expiresAt : "",
          count: docs.results.length,
          documents: status === "Approved" ? docs.results.map(view) : [],
        });
      }
      const docsRequest = path.match(
        /^properties\/([^/]+)\/document-requests$/,
      );
      if (docsRequest && req.method === "POST") {
        await limit(`docreq:${user.id}`, 10);
        const property = await database
          .prepare(
            `SELECT id,workspace_id,payload FROM seller_records WHERE id=? AND ${publicWhere}`,
          )
          .bind(docsRequest[1])
          .first<PropertyRow>();
        if (!property) fail("This property is no longer available.", 404);
        const have = await accessFor(docsRequest[1]);
        if (have) {
          const status = docStatus(JSON.parse(have.payload));
          if (status === "Pending" || status === "Approved")
            return json({ status });
        }
        const docs = await docList(docsRequest[1]);
        if (!docs.results.length)
          fail("The seller has not added original documents yet.", 409);
        const at = new Date(now).toISOString(),
          listing = JSON.parse(property!.payload);
        const payload = {
          propertyId: docsRequest[1],
          buyerId: user.id,
          buyerName: user.name,
          buyerEmail: user.email,
          status: "Pending",
          requestedAt: at,
          decidedAt: "",
          expiresAt: "",
          assignedTo: listing.assignedTo || "",
          title: String(listing.title || ""),
        };
        if (have) {
          const row = await database
            .prepare("SELECT version FROM seller_records WHERE id=?")
            .bind(have.id)
            .first<{ version: number }>();
          const result = await database
            .prepare(
              "UPDATE seller_records SET payload=?,version=version+1,updated=? WHERE id=? AND version=?",
            )
            .bind(JSON.stringify(payload), at, have.id, row?.version)
            .run();
          if (!result.meta.changes) fail("Try again.", 409);
        } else
          await database
            .prepare(
              "INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,'docaccess',?,1,?,?)",
            )
            .bind(
              crypto.randomUUID(),
              property!.workspace_id,
              JSON.stringify(payload),
              at,
              at,
            )
            .run();
        return json({ status: "Pending" }, 201);
      }
      const docFile = path.match(/^documents\/([^/]+)\/file$/);
      if (docFile && req.method === "GET") {
        await limit(`docview:${user.id}`, 60);
        const doc = await database
          .prepare(
            "SELECT id,workspace_id,payload FROM seller_records WHERE id=? AND kind='document'",
          )
          .bind(docFile[1])
          .first<PropertyRow>();
        if (!doc) fail("Document not found.", 404);
        const d = JSON.parse(doc!.payload),
          access = await accessFor(String(d.propertyId));
        const ap = access ? JSON.parse(access.payload) : null;
        if (!ap || docStatus(ap) !== "Approved")
          fail(
            "The seller has not approved your access, or it has expired.",
            403,
          );
        const bucket = options.documents?.bucket,
          secret = options.documents?.key;
        if (!bucket || !secret)
          fail("Document viewing is not set up on the server.", 503);
        const stored = await bucket!.get(String(d.objectKey));
        if (!stored) fail("File not found.", 404);
        const raw = Uint8Array.from(atob(secret!), (c) => c.charCodeAt(0));
        if (raw.length !== 32)
          fail("Document viewing is not set up on the server.", 503);
        const key = await crypto.subtle.importKey(
          "raw",
          raw,
          "AES-GCM",
          false,
          ["decrypt"],
        );
        const plain = new Uint8Array(
          await crypto.subtle.decrypt(
            {
              name: "AES-GCM",
              iv: Uint8Array.from(atob(String(d.iv)), (c) => c.charCodeAt(0)),
            },
            key,
            await stored!.arrayBuffer(),
          ),
        );
        let binary = "";
        for (let i = 0; i < plain.length; i += 8192)
          binary += String.fromCharCode(...plain.subarray(i, i + 8192));
        const at = new Date(now).toISOString();
        await database
          .prepare(
            "INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,'docview',?,1,?,?)",
          )
          .bind(
            crypto.randomUUID(),
            doc!.workspace_id,
            JSON.stringify({
              propertyId: d.propertyId,
              docId: doc!.id,
              label: String(d.label || d.filename || "Document"),
              buyerId: user.id,
              buyerName: user.name,
              at,
              assignedTo: ap.assignedTo || "",
            }),
            at,
            at,
          )
          .run();
        return json({
          id: doc!.id,
          label: String(d.label || d.filename || "Document"),
          mime: String(d.mime),
          data: btoa(binary),
          expiresAt: ap.expiresAt,
          viewer: user.name,
        });
      }
      if (path === "enquiries" && req.method === "GET") {
        const rows = await database
          .prepare(
            "SELECT b.id,b.property_id,b.created,r.updated,r.payload FROM buyer_enquiries b LEFT JOIN seller_records r ON r.id=b.id AND r.kind='enquiry' WHERE b.buyer_id=? ORDER BY b.created DESC LIMIT 100",
          )
          .bind(user.id)
          .all<{
            id: string;
            property_id: string;
            created: string;
            updated: string | null;
            payload: string | null;
          }>();
        return json({
          enquiries: rows.results.map((row) => {
            const p = JSON.parse(row.payload || "{}"); // What the seller team wrote to this buyer is shared; their private notes and history are not.
            const messages = (Array.isArray(p.messages) ? p.messages : [])
              .filter(
                (m: { body?: unknown; at?: unknown }) =>
                  typeof m?.body === "string" && typeof m?.at === "string",
              )
              .slice(-50)
              .map((m: { body: string; at: string; sender?: string }) => ({
                from: m.sender === p.buyerId ? "buyer" : "seller",
                body: m.body.slice(0, 2000),
                at: m.at,
              }));
            return {
              id: row.id,
              propertyId: row.property_id,
              created: row.created,
              updated: row.updated || row.created,
              messages,
              followUp: typeof p.nextAt === "string" ? p.nextAt : "",
              // When the seller accepted or declined, and when they planned the follow-up: later messages do not move these.
              statusAt: typeof p.statusAt === "string" ? p.statusAt : "",
              followUpAt: typeof p.followUpAt === "string" ? p.followUpAt : "",
              message: p.buyerMessage || "",
              sellerSeenAt:
                typeof p.sellerSeenAt === "string" ? p.sellerSeenAt : "",
              buyerSeenAt:
                typeof p.buyerSeenAt === "string" ? p.buyerSeenAt : "",
              status: p.status || "Closed",
              stage: p.stage || "",
            };
          }),
        });
      }
      // Read receipt: records when the buyer last opened this chat, so the seller sees their messages were read. Only written when there is something new to mark.
      const seenRoute = path.match(/^enquiries\/([^/]+)\/seen$/);
      if (seenRoute && req.method === "POST") {
        const row = await database
          .prepare(
            "SELECT r.id,r.payload,r.version FROM buyer_enquiries b JOIN seller_records r ON r.id=b.id AND r.kind='enquiry' WHERE b.id=? AND b.buyer_id=?",
          )
          .bind(seenRoute[1], user.id)
          .first<{ id: string; payload: string; version: number }>();
        if (!row) fail("Conversation not found.", 404);
        await limit(`seen:${user.id}`, 600);
        const p = JSON.parse(row!.payload),
          messages = Array.isArray(p.messages) ? p.messages : [];
        const newest = messages.reduce(
          (latest: number, m: { sender?: string; at?: string }) =>
            m.sender !== user.id
              ? Math.max(latest, Date.parse(m.at || "") || 0)
              : latest,
          0,
        );
        if (!newest || newest <= (Date.parse(p.buyerSeenAt || "") || 0))
          return json({ ok: true });
        p.buyerSeenAt = new Date(now).toISOString();
        const result = await database
          .prepare(
            "UPDATE seller_records SET payload=?,version=version+1 WHERE id=? AND version=?",
          )
          .bind(JSON.stringify(p), row!.id, row!.version)
          .run();
        if (!result.meta.changes)
          fail("The chat just changed. Try again.", 409);
        return json({ ok: true });
      }
      const conversation = path.match(/^enquiries\/([^/]+)\/messages$/);
      if (conversation && req.method === "POST") {
        const b = await body(req),
          message = text(b.message, "Message", 2000),
          requestId = text(b.requestId, "Request ID", 100);
        const row = await database
          .prepare(
            "SELECT r.id,r.payload,r.version FROM buyer_enquiries b JOIN seller_records r ON r.id=b.id AND r.kind='enquiry' WHERE b.id=? AND b.buyer_id=?",
          )
          .bind(conversation[1], user.id)
          .first<{ id: string; payload: string; version: number }>();
        if (!row) fail("Conversation not found.", 404);
        const p = JSON.parse(row!.payload),
          messages = Array.isArray(p.messages) ? p.messages : [];
        const previous = messages.find(
          (m: { sender?: string; requestId?: string }) =>
            m.sender === user.id && m.requestId === requestId,
        );
        if (previous) {
          if (previous.body !== message)
            fail("Request ID already used for another message.", 409);
          return json({ ok: true });
        }
        if (!["Pending", "Accepted"].includes(p.status))
          fail("This conversation is closed.", 409);
        await limit(`chat:${user.id}`, 100);
        p.messages = [
          ...messages,
          {
            body: message,
            sender: user.id,
            at: new Date(now).toISOString(),
            requestId,
          },
        ];
        if (JSON.stringify(p).length > 650000)
          fail("This conversation has reached its message limit.", 409);
        const result = await database
          .prepare(
            "UPDATE seller_records SET payload=?,version=version+1,updated=? WHERE id=? AND version=?",
          )
          .bind(
            JSON.stringify(p),
            new Date(now).toISOString(),
            row!.id,
            row!.version,
          )
          .run();
        if (!result.meta.changes)
          fail("A new message arrived. Refresh and try again.", 409);
        return json({ ok: true }, 201);
      }
      // Starting a chat with a seller about a property costs coins once per property. A chat that already exists is free.
      // The app asks first (428) and resends with payWith: true when the buyer agrees; 402 means not enough coins.
      if (path === "enquiries/unlock" && req.method === "POST") {
        const b = await body(req), propertyId = text(b.propertyId, "Property ID", 100);
        const existing = await database
          .prepare("SELECT id FROM buyer_enquiries WHERE buyer_id=? AND property_id=? LIMIT 1")
          .bind(user.id, propertyId)
          .first<{ id: string }>();
        if (existing) return json({ unlocked: true, charged: false });
        if (await hasPaid(database, user.id, "chat-unlock", propertyId)) return json({ unlocked: true, charged: false });
        // Checked before any coins are taken: a sold, withdrawn or unknown property cannot be asked about.
        const open = await database
          .prepare(`SELECT id FROM seller_records WHERE id=? AND ${publicWhere}`)
          .bind(propertyId)
          .first<{ id: string }>();
        if (!open) fail("This property is no longer available.", 404);
        const cost = COIN_COSTS.chatUnlock;
        if (b.payWith !== true)
          return json({ error: `An enquiry with the seller about this property costs ${cost} coins. Do you want to spend ${cost} coins from your wallet to start the enquiry?`, cost, confirm: true }, 428);
        if (!(await spendCoins(database, user.id, cost, "chat-unlock", propertyId, true))) {
          // A second tap can arrive while the first is being charged: that one is already paid.
          if (await hasPaid(database, user.id, "chat-unlock", propertyId)) return json({ unlocked: true, charged: false });
          return json({ error: `You need ${cost} coins to chat with the seller. Top up in the Wallet.`, cost }, 402);
        }
        return json({ unlocked: true, charged: true });
      }
      if (path === "enquiries" && req.method === "POST") {
        const b = await body(req),
          requestId = text(b.requestId, "Request ID", 100),
          propertyId = text(b.propertyId, "Property ID", 100),
          message = text(b.message, "Message", 2000);
        const previous = await database
          .prepare(
            "SELECT id,property_id FROM buyer_enquiries WHERE buyer_id=? AND request_id=?",
          )
          .bind(user.id, requestId)
          .first<{ id: string; property_id: string }>();
        if (previous) {
          if (previous.property_id !== propertyId)
            fail("Request ID already used for another property.", 409);
          return json({ id: previous.id }, 200);
        }
        await limit(`enquiry:${user.id}`, 20);
        const property = await database
          .prepare(
            `SELECT id,workspace_id,payload FROM seller_records WHERE id=? AND ${publicWhere}`,
          )
          .bind(propertyId)
          .first<PropertyRow>();
        if (!property) fail("This property is no longer available.", 404);
        // The chat must have been paid for (enquiries/unlock), unless this buyer already has one about the property.
        const earlier = await database
          .prepare("SELECT id FROM buyer_enquiries WHERE buyer_id=? AND property_id=? LIMIT 1")
          .bind(user.id, propertyId)
          .first<{ id: string }>();
        if (!earlier && !(await hasPaid(database, user.id, "chat-unlock", propertyId)))
          return json({ error: `An enquiry about this property costs ${COIN_COSTS.chatUnlock} coins. Open the property and tap Enquiry to start it.`, cost: COIN_COSTS.chatUnlock }, 402);
        const p = JSON.parse(property!.payload),
          id = crypto.randomUUID(),
          created = new Date(now).toISOString();
        // The buyer's own mobile number (from their account), so the seller can call back. Anything that is not a valid 10-digit number is dropped.
        const digits =
            typeof b.phone === "string" ? b.phone.replace(/\D/g, "") : "",
          phone = /^[6-9][0-9]{9}$/.test(digits) ? digits : "";
        const payload = {
          name: user.name,
          email: user.email,
          buyerId: user.id,
          buyerMessage: message,
          propertyId,
          status: "Pending",
          stage: "New interest",
          source: "AgentMart Buyer",
          assignedTo: p.assignedTo || "",
          phone,
          note: "",
          nextAt: "",
          history: [],
          messages: [{ body: message, sender: user.id, at: created }],
        };
        await database.batch([
          database
            .prepare(
              `INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) SELECT ?,workspace_id,'enquiry',?,1,?,? FROM seller_records WHERE id=? AND ${publicWhere}`,
            )
            .bind(id, JSON.stringify(payload), created, created, propertyId),
          database
            .prepare(
              "INSERT INTO buyer_enquiries(id,buyer_id,request_id,property_id,created) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM seller_records WHERE id=?)",
            )
            .bind(id, user.id, requestId, propertyId, created, id),
        ]);
        const inserted = await database
          .prepare("SELECT id FROM buyer_enquiries WHERE id=?")
          .bind(id)
          .first();
        if (!inserted) fail("This property is no longer available.", 404);
        return json({ id }, 201);
      }
      // ---- Site visits: the buyer asks for a time, confirms the seller's proposal, reschedules or cancels. ----
      // A visit is a seller_records row (kind='visit') linked to an enquiry the buyer owns; nothing else about the seller workspace is exposed.
      const visitView = (row: { id: string; payload: string }, myRating = 0) => {
        const p = JSON.parse(row.payload),
          at = Date.parse(p.scheduled);
        return {
          id: row.id,
          enquiryId: String(p.enquiryId || ""),
          propertyId: String(p.propertyId || ""),
          scheduled: String(p.scheduled || ""),
          status: String(p.status || "Proposed"),
          proposedBy: p.proposedBy === "buyer" ? "buyer" : "seller",
          buyerConfirmed: !!p.buyerConfirmed,
          canRate: visitOver(p.status, p.scheduled, now),
          myRating,
          rescheduleCount: Number(p.rescheduleCount) || 0,
          cancelReason:
            typeof p.cancelReason === "string" ? p.cancelReason : "",
          canChange:
            ["Proposed", "Confirmed"].includes(p.status) &&
            Number.isFinite(at) &&
            at - now >= visitLockMs,
          canReschedule:
            ["Proposed", "Confirmed"].includes(p.status) &&
            Number.isFinite(at) &&
            at - now >= visitLockMs &&
            (Number(p.rescheduleCount) || 0) < maxReschedules,
        };
      };
      const checkVisitTime = (value: unknown) => {
        const at = typeof value === "string" ? Date.parse(value) : NaN;
        if (!Number.isFinite(at)) fail("Select a valid date and time.");
        if (at - now < visitLockMs)
          fail("Choose a time at least 2 hours from now.");
        if (at - now > 90 * 86400000)
          fail("Choose a time within the next 90 days.");
        return new Date(at).toISOString();
      };
      if (path === "visits" && req.method === "GET") {
        const rows = await database
          .prepare(
            "SELECT v.id,v.payload,v.workspace_id FROM buyer_enquiries b JOIN seller_records v ON v.kind='visit' AND json_extract(v.payload,'$.enquiryId')=b.id WHERE b.buyer_id=? ORDER BY json_extract(v.payload,'$.scheduled') DESC LIMIT 100",
          )
          .bind(user.id)
          .all<{ id: string; payload: string; workspace_id: string }>();
        const mine = await ratingsBy(database, user.id);
        return json({ visits: rows.results.map((row) => visitView(row, mine.get(row.workspace_id))) });
      }
      if (path === "visits" && req.method === "POST") {
        const b = await body(req),
          enquiryId = text(b.enquiryId, "Enquiry ID", 100),
          scheduled = checkVisitTime(b.scheduled);
        await limit(`visit:${user.id}`, 30);
        const enquiry = await database
          .prepare(
            "SELECT r.id,r.workspace_id,r.payload FROM buyer_enquiries b JOIN seller_records r ON r.id=b.id AND r.kind='enquiry' WHERE b.id=? AND b.buyer_id=?",
          )
          .bind(enquiryId, user.id)
          .first<{ id: string; workspace_id: string; payload: string }>();
        if (!enquiry) fail("Enquiry not found.", 404);
        const e = JSON.parse(enquiry!.payload);
        if (!["Pending", "Accepted"].includes(e.status))
          fail("This enquiry is closed, so a visit cannot be requested.", 409);
        const open = await database
          .prepare(
            "SELECT id FROM seller_records WHERE kind='visit' AND workspace_id=? AND json_extract(payload,'$.enquiryId')=? AND json_extract(payload,'$.status') IN ('Proposed','Confirmed') AND json_extract(payload,'$.scheduled')>? LIMIT 1",
          )
          .bind(enquiry!.workspace_id, enquiryId, new Date(now).toISOString())
          .first();
        if (open)
          fail(
            "You already have a visit planned for this property. Reschedule it instead.",
            409,
          );
        const id = crypto.randomUUID(),
          created = new Date(now).toISOString();
        const payload = {
          enquiryId,
          propertyId: e.propertyId,
          assignedTo: e.assignedTo || "",
          scheduled,
          status: "Proposed",
          buyerConfirmed: true,
          proposedBy: "buyer",
          rescheduleCount: 0,
          cancelReason: "",
          note: "",
          history: [
            { at: created, by: "buyer", action: "requested", scheduled },
          ],
        };
        await database
          .prepare(
            "INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,'visit',?,1,?,?)",
          )
          .bind(
            id,
            enquiry!.workspace_id,
            JSON.stringify(payload),
            created,
            created,
          )
          .run();
        return json(
          { visit: visitView({ id, payload: JSON.stringify(payload) }) },
          201,
        );
      }
      if (path === "seller-rating" && req.method === "GET") {
        const row = await database
          .prepare(`SELECT workspace_id FROM seller_records WHERE id=? AND ${listedWhere}`)
          .bind(url.searchParams.get("propertyId") || "")
          .first<{ workspace_id: string }>();
        return json(row ? await sellerRating(database, row.workspace_id) : { count: 0, average: 0 });
      }
      const rateVisit = path.match(/^visits\/([^/]+)\/rate$/);
      if (rateVisit && req.method === "POST") {
        const row = await database
          .prepare(
            "SELECT v.id,v.payload,v.workspace_id FROM seller_records v JOIN buyer_enquiries b ON b.id=json_extract(v.payload,'$.enquiryId') WHERE v.id=? AND v.kind='visit' AND b.buyer_id=?",
          )
          .bind(rateVisit[1], user.id)
          .first<{ id: string; payload: string; workspace_id: string }>();
        if (!row) fail("Visit not found.", 404);
        const stars = Number((await body(req)).stars);
        if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail("Choose 1 to 5 stars.");
        const p = JSON.parse(row!.payload);
        if (!visitOver(p.status, p.scheduled, now)) fail("You can rate the seller after the visit.", 409);
        await limit(`visit:${user.id}`, 30);
        await rateSeller(database, user.id, row!.workspace_id, row!.id, stars);
        return json({ visit: visitView(row!, stars) });
      }
      const visitAction = path.match(
        /^visits\/([^/]+)\/(confirm|reschedule|cancel)$/,
      );
      if (visitAction && req.method === "POST") {
        const row = await database
          .prepare(
            "SELECT v.id,v.payload,v.version FROM seller_records v JOIN buyer_enquiries b ON b.id=json_extract(v.payload,'$.enquiryId') WHERE v.id=? AND v.kind='visit' AND b.buyer_id=?",
          )
          .bind(visitAction[1], user.id)
          .first<{ id: string; payload: string; version: number }>();
        if (!row) fail("Visit not found.", 404);
        await limit(`visit:${user.id}`, 30);
        const p = JSON.parse(row!.payload),
          action = visitAction[2],
          at = Date.parse(p.scheduled),
          stamp = new Date(now).toISOString();
        if (!["Proposed", "Confirmed"].includes(p.status))
          fail("This visit can no longer be changed.", 409);
        if (!Number.isFinite(at) || at - now < visitLockMs)
          fail(
            "This visit starts soon. Please call the seller to change it.",
            409,
          );
        const history = Array.isArray(p.history) ? p.history.slice(-49) : [];
        if (action === "confirm") {
          if (p.proposedBy === "buyer")
            fail(
              "You proposed this time. The seller needs to confirm it.",
              409,
            );
          if (p.status === "Confirmed" && p.buyerConfirmed)
            return json({ visit: visitView(row!) });
          p.buyerConfirmed = true;
          p.status = "Confirmed";
          history.push({
            at: stamp,
            by: "buyer",
            action: "confirmed",
            scheduled: p.scheduled,
          });
        } else if (action === "reschedule") {
          const b = await body(req),
            scheduled = checkVisitTime(b.scheduled);
          if ((Number(p.rescheduleCount) || 0) >= maxReschedules)
            fail(
              `A visit can be rescheduled ${maxReschedules} times. Please call the seller.`,
              409,
            );
          p.scheduled = scheduled;
          p.status = "Proposed";
          p.buyerConfirmed = true;
          p.proposedBy = "buyer";
          p.rescheduleCount = (Number(p.rescheduleCount) || 0) + 1;
          p.remindersSent = {};
          history.push({
            at: stamp,
            by: "buyer",
            action: "rescheduled",
            scheduled,
          });
        } else {
          const b = await body(req).catch(
            () => ({}) as Record<string, unknown>,
          );
          p.status = "Cancelled";
          p.cancelReason =
            typeof b.reason === "string" ? b.reason.trim().slice(0, 300) : "";
          history.push({
            at: stamp,
            by: "buyer",
            action: "cancelled",
            scheduled: p.scheduled,
          });
        }
        p.history = history;
        const result = await database
          .prepare(
            "UPDATE seller_records SET payload=?,version=version+1,updated=? WHERE id=? AND kind='visit' AND version=?",
          )
          .bind(JSON.stringify(p), stamp, row!.id, row!.version)
          .run();
        if (!result.meta.changes)
          fail("This visit was just updated. Refresh and try again.", 409);
        return json({
          visit: visitView({ id: row!.id, payload: JSON.stringify(p) }),
        });
      }
      return fail("Endpoint not found.", 404);
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (!status) console.error("Buyer API failed:", error);
      return json(
        {
          error: status
            ? (error as Error).message
            : "Backend unavailable. Check database migrations and try again.",
        },
        status || 503,
      );
    }
  };
}
