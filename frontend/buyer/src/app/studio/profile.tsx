// Profile with no web page underneath: photo, switching to the Buyer account and signing out.
import { useState } from 'react';
import { router, type Href } from 'expo-router';
import { translateText } from '../../../../shared/seller-lib/seller-i18n';
import { useAuth } from '../../auth/AuthProvider';
import { showMessage } from '../../dialogs';
import { t as appText } from '../../i18n';
import { beginRoleSwitch } from '../../role-switch';
import ProfileScreen from '../../seller/screens/ProfileScreen';
import SignOutConfirm from '../../seller/components/SignOutConfirm';
import StudioPage, { type Page } from '../../seller/components/StudioPage';
import { useSellerPhoto } from '../../seller/hooks/useSellerPhoto';
import { useSellerSignOut } from '../../seller/hooks/useSellerSignOut';

export default function Profile() {
  return <StudioPage page="Profile">{page => <Loaded {...page} />}</StudioPage>;
}

function Loaded({ data, origin, theme, language }: Page) {
  const auth = useAuth();
  const signOut = useSellerSignOut(origin);
  const { photo, error, save, remove } = useSellerPhoto(data.user.userId || '');
  const [asking, setAsking] = useState(false);
  const t = (text: string) => translateText(text, language) ?? text;

  function switchToBuyer() {
    router.replace('/discover');
    void beginRoleSwitch('BUYER', () => auth.switchRole('BUYER')).then(failed => {
      if (!failed) return;
      router.replace('/studio/profile' as Href);
      showMessage(appText('Could not switch accounts'), appText(failed));
    });
  }

  return <>
    <ProfileScreen name={data.user.name || ''} email={data.user.email || ''} photo={photo} photoError={error && t(error)} theme={theme} language={language}
      onPhoto={dataUrl => void save(dataUrl)} onRemovePhoto={remove} onSwitch={switchToBuyer} onSignOut={() => setAsking(true)} />
    {asking && <SignOutConfirm theme={theme} t={t} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); void signOut(); }} />}
  </>;
}
