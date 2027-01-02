// Web keeps loading Seller Studio in its iframe (SellerView.web.tsx). Importing the DOM component here would
// also put Seller Studio's page-wide CSS on the Buyer screens.
export default function SellerDomView(_props: { visible: boolean; onTheme?: (dark: boolean) => void }) { return null; }
