// Chats with no web page underneath. An open conversation fills the screen, as on the web.
import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { canWrite, isAdmin } from '../../../../shared/seller-lib/access';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import ChatScreen from '../../seller/screens/ChatScreen';
import ChatsScreen from '../../seller/screens/ChatsScreen';
import StudioPage, { type Page } from '../../seller/components/StudioPage';
import { useChats } from '../../seller/hooks/useChats';

function Content({ data, theme, language, perform, reload, first, onOpen }: Page & { first: string; onOpen: (open: boolean) => void }) {
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const { list, chat, listActions, chatActions, openId } = useChats({ data, t, perform, reload, canWrite: canWrite(data.user.role || ''), admin: isAdmin(data.user.role || ''), first });
  useEffect(() => { onOpen(!!chat); }, [chat, onOpen]);
  useEffect(() => {
    if (!openId) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { chatActions.back(); return true; });
    return () => subscription.remove();
  }, [openId, chatActions]);
  return chat ? <ChatScreen key={openId} chat={chat} theme={theme} actions={chatActions} />
    : <ChatsScreen list={list} userId={String(data.user.userId || '')} theme={theme} actions={listActions} />;
}

export default function Chats() {
  const { open } = useLocalSearchParams<{ open?: string }>();
  const [full, setFull] = useState(false);
  return <StudioPage page="Chats" full={full}>{props => <Content {...props} first={open || ''} onOpen={setFull} />}</StudioPage>;
}
