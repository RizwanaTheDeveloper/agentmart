// What the Chats screens can ask for: over the web page (DOM view) the page's controls are operated.
import { clickNth, sendMessage, typeMessage, typeSearch } from './chat-scripts';

export type ListActions = { refresh: () => void; search: (value: string) => void; filter: (index: number) => void; open: (index: number) => void };
export type ChatActions = { back: () => void; decide: (index: number) => void; type: (value: string) => void; send: (value: string) => void };

export const webListActions = (run: (script: string) => void): ListActions => ({
  refresh: () => run(clickNth('.chat-refresh')),
  search: value => run(typeSearch(value)),
  filter: index => run(clickNth('.chat-filters button', index)),
  open: index => run(clickNth('.enquiry-card', index)),
});
export const webChatActions = (run: (script: string) => void): ChatActions => ({
  back: () => run(clickNth('.chat-back')),
  decide: index => run(clickNth('.chat-page .detail-actions button', index)),
  type: value => run(typeMessage(value)),
  send: value => run(sendMessage(value)),
});
