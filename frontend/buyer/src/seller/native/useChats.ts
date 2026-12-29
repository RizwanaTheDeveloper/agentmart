// The Chats page of seller/app/studio.tsx: the list, one conversation, sending, accept or decline and read
// marks, all against the Seller server.
import { useEffect, useRef, useState } from 'react';
import type { WorkspaceData } from '../../../../seller/lib/model';
import type { ChatActions, ListActions } from '../modules/chat-actions';
import type { Chat, ChatList } from '../modules/slot';
import type { Perform } from './useSellerWorkspace';

const fromBuyer = (e: any, m: any) => m.sender === 'buyer' || m.sender === e.buyerId;
const unseenCount = (e: any) => { const seen = e.sellerSeenAt ? Date.parse(e.sellerSeenAt) : 0; return (e.messages || []).filter((m: any) => fromBuyer(e, m) && Date.parse(m.at) > seen).length; };
const unseen = (e: any) => { const last = (e.messages || []).at(-1); return !!last && fromBuyer(e, last) && (!e.sellerSeenAt || Date.parse(last.at) > Date.parse(e.sellerSeenAt)); };

function day(iso: string, t: (text: string) => string) {
  const d = new Date(iso), today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  return d.toDateString() === today.toDateString() ? t('Today') : d.toDateString() === yesterday.toDateString() ? t('Yesterday')
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
const clock = (date: Date) => date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

type Options = { data: WorkspaceData; t: (text: string) => string; perform: Perform; reload: () => void; canWrite: boolean; admin: boolean; first?: string };

export function useChats({ data, t, perform, reload, canWrite, admin, first = '' }: Options) {
  const [openId, setOpenId] = useState(first), [search, setSearch] = useState(''), [filter, setFilter] = useState(0);
  const [draft, setDraft] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ id: string; body: string; at: string }[]>([]);

  const records = (data.records || []) as any[];
  const enquiries = records.filter(r => r.kind === 'enquiry');
  const property = (id: string) => records.find(r => r.kind === 'property' && r.id === id);
  const selected = enquiries.find(e => e.id === openId);

  // Messages are saved one after another, each on top of the record as the last save left it.
  const latest = useRef(data);
  useEffect(() => { latest.current = data; }, [data]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  // Buyer messages arrive while the page is open: check every 5 seconds.
  useEffect(() => { const timer = setInterval(reload, 5000); return () => clearInterval(timer); }, [reload]);
  // An open conversation with something new in it is marked as read.
  const toMark = selected && unseen(selected) && !data.demo ? selected : null;
  const markKey = toMark ? `${toMark.id}:${toMark.version}` : '';
  const marked = useRef('');
  useEffect(() => {
    if (!toMark || marked.current === markKey) return;
    marked.current = markKey;
    perform('seen', { id: toMark.id, version: toMark.version }).catch(() => undefined);
  }, [toMark, markKey, perform]);

  const shown = enquiries.filter(e => [e.name, property(e.propertyId)?.title, (e.messages || []).at(-1)?.body || e.message].join(' ').toLowerCase().includes(search.toLowerCase()))
    .filter(e => filter === 0 || (filter === 1) === unseen(e));
  const counts = [enquiries.length, enquiries.filter(unseen).length, enquiries.filter(e => !unseen(e)).length];
  const list: ChatList = {
    title: t('Chats'), placeholder: t('Search chats'), search, filter, refreshing: false,
    filters: ['All', 'Unread', 'Read'].map((label, i) => ({ label: t(label), count: String(counts[i]) })),
    rows: shown.map(e => {
      const last = (e.messages || []).at(-1), at = last?.at || e.updated || e.created, date = at ? new Date(at) : null;
      return {
        initial: String(e.name || '?').slice(0, 1).toUpperCase(), name: e.name,
        time: date && !isNaN(date.getTime()) ? date.toDateString() === new Date().toDateString() ? clock(date) : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '',
        unreadCount: unseen(e) ? String(Math.min(unseenCount(e), 99)) : '',
        property: property(e.propertyId)?.title || 'Property unavailable',
        preview: last ? (last.sender === 'buyer' ? '' : 'You: ') + last.body : e.message || e.stage, unread: unseen(e),
      };
    }),
    empty: shown.length ? null : filter === 1 || search.trim() ? { title: t('No matching chats'), text: t('Try another search or filter.') } : { title: t('No chats yet'), text: t('Buyer messages from your listings will appear here.') },
  };

  let chat: Chat | null = null;
  if (selected) {
    const waiting = pending.filter(x => x.id === selected.id);
    const messages = [...(selected.messages || []), ...waiting.map(x => ({ body: x.body, at: x.at, sender: data.user.userId, pending: true }))];
    const items: Chat['items'] = [];
    let previousDay = '', previousMine: boolean | null = null;
    for (const m of messages) {
      const mine = !fromBuyer(selected, m), date = new Date(m.at).toDateString();
      if (date !== previousDay) items.push({ kind: 'day', body: day(m.at, t) });
      items.push({
        kind: 'message', body: m.body, mine, first: date !== previousDay || mine !== previousMine, pending: !!m.pending, time: clock(new Date(m.at)),
        tick: !m.pending && mine && selected.buyerId ? selected.buyerSeenAt && Date.parse(m.at) <= Date.parse(selected.buyerSeenAt) ? 'read' : 'sent' : '',
      });
      previousDay = date; previousMine = mine;
    }
    if (!messages.length) items.push({ kind: 'empty', body: t('No messages recorded yet.') });
    chat = {
      initial: String(selected.name || '?').slice(0, 1).toUpperCase(), name: selected.name, property: property(selected.propertyId)?.title || '',
      notes: [t('Chat inside iSmart Realty · No mobile numbers shared'), ...((selected.messages || []).length >= 50 ? [t('Showing the latest 50 messages.')] : []), ...(error ? [error] : [])],
      actions: admin && selected.status === 'Pending' ? ['Accept enquiry', 'Decline'].map(label => ({ label: t(label), disabled: busy })) : [],
      items, draft, placeholder: t('Type a message'), canWrite,
    };
  }

  const open = (id: string) => { setOpenId(id); setDraft(''); setError(''); };
  const listActions: ListActions = { refresh: reload, search: setSearch, filter: setFilter, open: index => open(shown[index]?.id ?? '') };
  const chatActions: ChatActions = {
    back: () => open(''),
    type: value => { setDraft(value); setError(''); },
    decide: index => {
      if (!selected) return;
      const status = ['Accepted', 'Declined'][index];
      setBusy(true);
      perform('save', { kind: 'enquiry', id: selected.id, version: selected.version, data: { ...selected, status } })
        .then(() => open(''), e => setError((e as Error).message)).finally(() => setBusy(false));
    },
    send: body => {
      if (!selected) return;
      const id = selected.id, message = { body, sender: data.user.userId, at: new Date().toISOString() };
      setDraft(''); setError(''); setPending(p => [...p, { id, body, at: message.at }]);
      queue.current = queue.current.then(async () => {
        const current = (latest.current.records as any[]).find(r => r.id === id);
        try {
          const next = await perform('save', { kind: 'enquiry', id, version: current.version, data: { ...current, messages: [...(current.messages || []), message] } });
          if (next) latest.current = next;
        } catch (e) { setError((e as Error).message); setDraft(d => d || body); reload(); }
        setPending(p => p.filter(x => !(x.id === id && x.at === message.at)));
      });
    },
  };
  return { list, chat, listActions, chatActions, openId };
}
