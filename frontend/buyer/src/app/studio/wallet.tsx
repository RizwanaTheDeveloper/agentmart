// Wallet with no web page underneath: balance, history and top-ups against the Seller server.
import WalletScreen from '../../seller/screens/WalletScreen';
import StudioPage, { type Page } from '../../seller/components/StudioPage';
import { useWallet } from '../../seller/hooks/useWallet';
import { useAuth } from '../../auth/AuthProvider';

export default function Wallet() {
  return <StudioPage page="Wallet">{page => <Loaded {...page} />}</StudioPage>;
}

function Loaded({ data, origin, theme, language }: Page) {
  const account = useAuth().session?.user.id || '';
  const { wallet, refresh, buy } = useWallet(origin, account, language);
  return <WalletScreen wallet={wallet} userId={data.user.userId || ''} theme={theme} actions={{ refresh, buy }} />;
}
