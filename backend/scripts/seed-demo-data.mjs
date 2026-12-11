// Fills the database with fictional demo data: users, a seller firm, property listings, saved and compared
// properties, enquiries with chat messages, a site visit and audit entries. It writes both the Prisma tables
// (schema from DATABASE_URL's ?schema=, e.g. "agentmart") and the workspace tables the buyer/seller apps read
// (public schema). Fixed IDs make it safe to run repeatedly: existing rows are left unchanged.
//
// Run from backend/ after `npx prisma migrate deploy` and `npm run setup`:
//   node --env-file=.env scripts/seed-demo-data.mjs
// Every demo account uses the password below; never run this against a production database with real users.
import { PrismaClient } from '@prisma/client';
import { Algorithm, hash } from '@node-rs/argon2';
import { createPool } from '../../frontend/seller/lib/render-postgres.mjs';

const DEMO_PASSWORD = 'Demo@12345';
if (!process.env.DATABASE_URL?.trim()) throw new Error('Set DATABASE_URL before seeding.');
if (process.env.NODE_ENV === 'production') throw new Error('Demo data is not seeded when NODE_ENV=production.');

const { listings } = await import(new URL('../../frontend/buyer/src/data/listings.ts', import.meta.url).href);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = 86400000, now = Date.now(), iso = offsetDays => new Date(now + offsetDays * day).toISOString();

// ---- People -------------------------------------------------------------------------------------------
const users = [
  { id: id(1), email: 'seller@agentmart.demo', name: 'Ravi Kumar', phone: '9876543210', role: 'SELLER' },
  { id: id(2), email: 'agent@agentmart.demo', name: 'Priya Sharma', phone: '9876543211', role: 'SELLER' },
  { id: id(11), email: 'buyer1@agentmart.demo', name: 'Ananya Reddy', phone: '9123456780', role: 'BUYER' },
  { id: id(12), email: 'buyer2@agentmart.demo', name: 'Suresh Rao', phone: '9123456781', role: 'BUYER' },
  { id: id(13), email: 'buyer3@agentmart.demo', name: 'Lakshmi Devi', phone: '9123456782', role: 'BUYER' },
];
const [owner, agent, buyer1, buyer2, buyer3] = users;
const firmId = id(101), branchId = id(102), workspaceId = 'ws_demo_sunrise';

// ---- Listings (the buyer app's fictional sample catalogue, published by the demo firm) -----------------
const typeCode = { Plot: 'plot', Apartment: 'apartment', House: 'house', Commercial: 'commercial', 'Farm land': 'farm-land' };
const coords = { Amaravati: [16.5131, 80.5165], Vijayawada: [16.5062, 80.648], Guntur: [16.3067, 80.4365] };
const properties = listings.map((item, index) => {
  const [lat, lon] = coords[item.city] || [16.5, 80.6];
  return { ...item, uuid: id(201 + index), lat: lat + index * 0.004, lon: lon + index * 0.004, assignedTo: index % 2 ? agent.id : owner.id };
});
const P = properties.map(p => p.uuid);

// ---- Enquiries with conversation messages --------------------------------------------------------------
const enquiries = [
  { id: id(301), buyer: buyer1, property: properties[1], status: 'Pending', stage: 'New interest', prismaStatus: 'PENDING', prismaStage: 'NEW_INTEREST', nextAt: iso(1),
    messages: [
      { body: 'Hi, is this apartment still available? I would like to know the maintenance charges.', from: buyer1, at: iso(-2) },
      { body: 'Yes, it is available. Maintenance is ₹3,500 per month including security and lift.', from: owner, at: iso(-1.9) },
      { body: 'Thanks! Is covered parking included?', from: buyer1, at: iso(-1.5) },
    ] },
  { id: id(302), buyer: buyer2, property: properties[2], status: 'Accepted', stage: 'Visit planning', prismaStatus: 'ACCEPTED', prismaStage: 'VISIT_PLANNING', nextAt: iso(2),
    messages: [
      { body: 'We are a family of four. Can we see the house this weekend?', from: buyer2, at: iso(-4) },
      { body: 'Of course. Saturday at 11 AM works. I will share the location pin.', from: agent, at: iso(-3.8) },
      { body: 'Saturday 11 AM is perfect. See you then.', from: buyer2, at: iso(-3.5) },
    ] },
  { id: id(303), buyer: buyer1, property: properties[4], status: 'Accepted', stage: 'Documents requested', prismaStatus: 'ACCEPTED', prismaStage: 'DOCUMENTS_REQUESTED', nextAt: iso(3),
    messages: [
      { body: 'Could you share the pattadar passbook and EC for this land?', from: buyer1, at: iso(-6) },
      { body: 'Sure, we will upload the documents by tomorrow.', from: owner, at: iso(-5.8) },
    ] },
  { id: id(304), buyer: buyer3, property: properties[0], status: 'Closed', stage: 'Not proceeding', prismaStatus: 'CLOSED', prismaStage: 'NOT_PROCEEDING', nextAt: null,
    messages: [
      { body: 'Is the price negotiable?', from: buyer3, at: iso(-10) },
      { body: 'There is a small margin. Our best price is ₹70 lakh.', from: owner, at: iso(-9.5) },
      { body: 'That is above my budget, thank you anyway.', from: buyer3, at: iso(-9) },
    ] },
];

// ---- Saved / compared / drafts per buyer -----------------------------------------------------------------
const buyerState = {
  [buyer1.id]: { saved: [P[1], P[4], P[5]], compared: [P[1], P[5]], drafts: [{ id: id(401), propertyId: P[3], message: 'Is this space suitable for a clinic?', created: iso(-1) }] },
  [buyer2.id]: { saved: [P[2], P[0]], compared: [], drafts: [] },
  [buyer3.id]: { saved: [P[0]], compared: [P[0], P[3]], drafts: [] },
};

const prisma = new PrismaClient();
const pool = createPool(process.env.DATABASE_URL);
try {
  // ===== Prisma tables =====================================================================================
  const types = [['plot', 'Plot'], ['apartment', 'Apartment'], ['house', 'House'], ['commercial', 'Commercial'], ['farm-land', 'Farm land']];
  for (const [code, name] of types) await prisma.propertyType.upsert({ where: { code }, create: { code, name }, update: {} });

  const passwordHash = await hash(DEMO_PASSWORD, { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
  for (const u of users) await prisma.user.upsert({ where: { id: u.id }, create: { ...u, passwordHash }, update: {} });

  await prisma.firm.upsert({ where: { id: firmId }, create: { id: firmId, name: 'Sunrise Realty (demo)', ownerId: owner.id }, update: {} });
  await prisma.branch.upsert({ where: { id: branchId }, create: { id: branchId, firmId, name: 'Vijayawada branch', city: 'Vijayawada' }, update: {} });
  for (const [u, role] of [[owner, 'OWNER'], [agent, 'AGENT']]) {
    await prisma.firmMember.upsert({ where: { firmId_userId: { firmId, userId: u.id } }, create: { firmId, userId: u.id, branchId, role }, update: {} });
  }

  for (const p of properties) {
    await prisma.property.upsert({ where: { id: p.uuid }, update: {}, create: {
      id: p.uuid, firmId, branchId, ownerId: owner.id, assignedToId: p.assignedTo, typeCode: typeCode[p.type] || 'plot',
      title: p.title, description: p.description, purpose: p.purpose === 'Rent' ? 'RENT' : 'SALE', status: 'AVAILABLE', published: true,
      price: p.price, area: p.area, unit: p.unit, city: p.city, locality: p.locality, facing: p.facing, bedrooms: p.bedrooms ?? null,
      latitude: p.lat, longitude: p.lon, attributes: { highlights: p.highlights },
    } });
  }

  for (const [userId, state] of Object.entries(buyerState)) {
    for (const propertyId of state.saved) await prisma.savedProperty.upsert({ where: { userId_propertyId: { userId, propertyId } }, create: { userId, propertyId }, update: {} });
    for (const propertyId of state.compared) await prisma.comparedProperty.upsert({ where: { userId_propertyId: { userId, propertyId } }, create: { userId, propertyId }, update: {} });
    for (const d of state.drafts) await prisma.enquiryDraft.upsert({ where: { id: d.id }, create: { id: d.id, userId, propertyId: d.propertyId, message: d.message }, update: {} });
  }

  for (const e of enquiries) {
    await prisma.enquiry.upsert({ where: { id: e.id }, update: {}, create: {
      id: e.id, firmId, propertyId: e.property.uuid, buyerId: e.buyer.id, assignedToId: e.property.assignedTo, requestId: `demo-${e.id}`,
      name: e.buyer.name, email: e.buyer.email, phone: e.buyer.phone, message: e.messages[0].body,
      status: e.prismaStatus, stage: e.prismaStage, nextAt: e.nextAt ? new Date(e.nextAt) : null,
      history: [{ at: e.messages[0].at, stage: 'NEW_INTEREST' }],
      messages: e.messages.map(m => ({ body: m.body, senderId: m.from.id, sender: m.from.role === 'BUYER' ? 'buyer' : 'seller', at: m.at })),
      createdAt: new Date(e.messages[0].at),
    } });
  }
  await prisma.siteVisit.upsert({ where: { id: id(501) }, update: {}, create: { id: id(501), firmId, enquiryId: enquiries[1].id, scheduledAt: new Date(iso(2)), status: 'CONFIRMED', buyerConfirmed: true, note: 'Meet at the gate. Bring ID proof.' } });
  for (const [n, action, targetId] of [[601, 'property.published', P[0]], [602, 'enquiry.accepted', enquiries[1].id], [603, 'visit.confirmed', id(501)]]) {
    await prisma.auditLog.upsert({ where: { id: id(n) }, update: {}, create: { id: id(n), firmId, actorId: owner.id, action, targetId } });
  }

  // ===== Workspace tables the apps read (public schema) =====================================================
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created = iso(-30);
    await client.query('INSERT INTO seller_workspaces(id,name,created) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [workspaceId, 'Sunrise Realty (demo)', created]);
    for (const [u, role] of [[owner, 'owner'], [agent, 'agent']]) {
      await client.query('INSERT INTO seller_members(workspace_id,user_id,email,name,role,active,joined) VALUES($1,$2,$3,$4,$5,1,$6) ON CONFLICT DO NOTHING', [workspaceId, u.id, u.email, u.name, role, created]);
    }
    for (const p of properties) {
      const payload = {
        title: p.title, type: p.type, purpose: p.purpose, price: p.price, area: p.area, unit: p.unit, village: p.locality, city: p.city,
        district: p.city === 'Vijayawada' ? 'NTR' : 'Guntur', facing: p.facing, ...(p.bedrooms !== undefined ? { bedrooms: p.bedrooms } : {}),
        description: p.description, highlights: p.highlights, status: 'Available', published: true, views: 12, phone: owner.phone,
        seller: 'Sunrise Realty (demo)', assignedTo: p.assignedTo, lat: p.lat, lon: p.lon, geoConfirmed: true,
      };
      await client.query('INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES($1,$2,$3,$4,1,$5,$5) ON CONFLICT DO NOTHING', [p.uuid, workspaceId, 'property', JSON.stringify(payload), created]);
    }
    // Buyer accounts are linked to their sign-in account by the same id, as the buyer API does on first sign-in.
    for (const b of [buyer1, buyer2, buyer3]) {
      await client.query('INSERT INTO buyer_users(id,email,name,password_hash,salt,created) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING', [b.id, b.email, b.name, 'linked-account', 'linked-account', created]);
      await client.query('INSERT INTO buyer_state(user_id,payload,version) VALUES($1,$2,1) ON CONFLICT DO NOTHING', [b.id, JSON.stringify(buyerState[b.id])]);
    }
    for (const e of enquiries) {
      const payload = {
        name: e.buyer.name, email: e.buyer.email, buyerId: e.buyer.id, buyerMessage: e.messages[0].body, propertyId: e.property.uuid,
        status: e.status, stage: e.stage, source: 'AgentMart Buyer', assignedTo: e.property.assignedTo, phone: e.buyer.phone,
        note: 'Demo enquiry.', nextAt: e.nextAt || '', history: [],
        messages: e.messages.map(m => ({ body: m.body, sender: m.from.id, at: m.at })),
      };
      const first = e.messages[0].at, last = e.messages.at(-1).at;
      await client.query('INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES($1,$2,$3,$4,1,$5,$6) ON CONFLICT DO NOTHING', [e.id, workspaceId, 'enquiry', JSON.stringify(payload), first, last]);
      await client.query('INSERT INTO buyer_enquiries(id,buyer_id,request_id,property_id,created) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [e.id, e.buyer.id, `demo-${e.id}`, e.property.uuid, first]);
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }

  console.log(`Demo data ready: ${users.length} users, ${properties.length} listings, ${enquiries.length} enquiries with messages.`);
  console.log(`Sign in with any of: ${users.map(u => u.email).join(', ')}  (password ${DEMO_PASSWORD})`);
} finally {
  await prisma.$disconnect();
  await pool.end();
}
