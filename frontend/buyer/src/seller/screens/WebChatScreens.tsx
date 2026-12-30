// The Chats screens over the web page (DOM view).
import ChatScreen from './ChatScreen';
import ChatsScreen from './ChatsScreen';
import { webChatActions, webListActions } from '../lib/chat-actions';

type Run = { run: (script: string) => void };

export function WebChatsScreen({ run, ...rest }: Omit<React.ComponentProps<typeof ChatsScreen>, 'actions'> & Run) {
  return <ChatsScreen {...rest} actions={webListActions(run)} />;
}
export function WebChatScreen({ run, ...rest }: Omit<React.ComponentProps<typeof ChatScreen>, 'actions'> & Run) {
  return <ChatScreen {...rest} actions={webChatActions(run)} />;
}
