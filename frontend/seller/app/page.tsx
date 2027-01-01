import Studio from './studio';
// Seller Studio reads the signed-in seller's data per visit, so render it on request instead of at build time.
export const dynamic = 'force-dynamic';
export default function Page(){return <Studio/>}
