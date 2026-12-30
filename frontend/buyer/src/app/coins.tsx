import { Redirect, type Href } from 'expo-router';

// Old /coins links open the Wallet at its own address.
export default function Coins() {
  return <Redirect href={'/wallet' as Href} />;
}
