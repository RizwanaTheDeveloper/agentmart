// Entry point for the standalone API: configuration comes from the environment, as on Render.
import { startSellerApiServer } from './server';

const authApiUrl = process.env.AUTH_API_URL;
if (!authApiUrl) throw new Error('AUTH_API_URL is required.');
const port = Number(process.env.PORT || 10000);
const buyerOrigins = process.env.BUYER_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean);

await startSellerApiServer(port, '0.0.0.0', {
  databaseUrl: process.env.DATABASE_URL,
  authApiUrl,
  documentKey: process.env.DOCUMENT_KEY,
  buyerOrigins,
});
console.log(`AgentMart API listening on port ${port}`);
