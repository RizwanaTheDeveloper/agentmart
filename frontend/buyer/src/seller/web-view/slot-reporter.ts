// Runs inside the DOM component. Watches for a page that has a native screen and reports its place to the app.
// The native screen is drawn above the page, so it is withdrawn whenever Seller Studio opens something over it
// (menu, dialog, assistant).
import { MODULE_PREFIX, type Box, type Chrome, type ModuleSlot } from '../lib/slot';

const box = (element: Element): Box => {
  const r = element.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
};
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

// The filters chosen on the web Properties page and the properties it lists, for the native screen to show.
function filterPanel(panel: Element) {
  const chips = [...panel.querySelectorAll('.fp-chips button')], inputs = [...panel.querySelectorAll('.fp-field input')], selects = [...panel.querySelectorAll('.pill-select')];
  return {
    title: textOf(panel, '.fp-head h3'), summary: textOf(panel, '.fp-head small'), close: panel.querySelector('.fp-close')?.getAttribute('aria-label') || '',
    clear: textOf(panel, '.fp-clear'), apply: textOf(panel, '.fp-apply'),
    groups: [...panel.querySelectorAll('.fp-group')].map(group => ({
      title: textOf(group, 'h4'),
      pair: !!group.querySelector('.fp-pair'),
      chips: [...group.querySelectorAll('.fp-chips button')].map(b => ({ label: b.textContent || '', on: b.classList.contains('active'), index: chips.indexOf(b) })),
      fields: [...group.querySelectorAll('.fp-field')].map(item => {
        const label = textOf(item, ':scope > span'), input = item.querySelector<HTMLInputElement>('input');
        return input ? { kind: 'input' as const, label, value: input.value, numeric: input.inputMode === 'numeric', index: inputs.indexOf(input) }
          : { kind: 'select' as const, label, value: textOf(item, '.pill-select-text'), index: selects.indexOf(item.querySelector('.pill-select')!) };
      }),
    })),
  };
}

function propertyList(main: Element) {
  const cards = [...main.querySelectorAll('.property-card[data-id], .prop-table tr[data-id]')];
  const [type, sort] = [...main.querySelectorAll('.prop-toolbar .pill-select-text')].map(e => e.textContent || '');
  const panel = main.querySelector('.filter-panel');
  return {
    panel: panel ? filterPanel(panel) : null,
    ids: cards.map(card => card.getAttribute('data-id') || ''),
    newViews: cards.map(card => card.querySelector('.stat-new')?.textContent || ''),
    status: Math.max(0, [...main.querySelectorAll('.property-status-selector .segmented-selector-option')].findIndex(b => b.classList.contains('active'))),
    search: main.querySelector<HTMLInputElement>('.prop-toolbar .search-field input')?.value || '',
    type: type || '', sort: sort || '',
    layout: main.querySelector('.prop-table') ? 'list' as const : 'grid' as const,
    filters: Number(main.querySelector('.prop-toolbar .filter-badge')?.textContent) || 0,
  };
}

// The words of an element, without those of the elements inside it.
const ownText = (element: Element | null) => [...element?.childNodes || []].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
const textOf = (root: Element, selector: string) => root.querySelector(selector)?.textContent || '';

function chatList(main: Element) {
  const input = main.querySelector<HTMLInputElement>('.search-field input');
  const buttons = [...main.querySelectorAll('.chat-filters button')];
  const empty = main.querySelector('.enquiry-panel .empty');
  return {
    title: textOf(main, '.page-heading h1'),
    placeholder: input?.placeholder || '',
    search: input?.value || '',
    filter: Math.max(0, buttons.findIndex(b => b.classList.contains('active'))),
    filters: buttons.map(b => ({ label: ownText(b), count: textOf(b, '.chat-count') })),
    refreshing: !!main.querySelector<HTMLButtonElement>('.chat-refresh')?.disabled,
    rows: [...main.querySelectorAll('.enquiry-card')].map(card => ({
      initial: textOf(card, '.avatar'),
      name: textOf(card, '.enquiry-card-top strong'),
      time: ownText(card.querySelector('.enquiry-card-top small')),
      unreadCount: textOf(card, '.unseen-count'),
      property: textOf(card, '.enquiry-card-property'),
      preview: textOf(card, '.enquiry-card-preview'),
      unread: !!card.querySelector('.enquiry-card-preview.unread'),
    })),
    empty: empty ? { title: textOf(empty, 'h3'), text: textOf(empty, 'p') } : null,
  };
}

function openChat(page: Element) {
  const box = page.querySelector<HTMLTextAreaElement>('textarea');
  return {
    initial: textOf(page, '.chat-head .avatar'),
    name: textOf(page, '.chat-head-copy strong'),
    property: textOf(page, '.chat-head-copy small'),
    notes: [...page.querySelectorAll('.chat-note')].map(note => note.textContent || ''),
    actions: [...page.querySelectorAll<HTMLButtonElement>('.detail-actions button')].map(b => ({ label: b.textContent || '', disabled: b.disabled })),
    items: [...page.querySelector('.conversation')?.children || []].map(item => item.classList.contains('bubble') ? {
      kind: 'message' as const,
      body: textOf(item, 'p'),
      mine: item.classList.contains('seller'),
      first: item.classList.contains('first'),
      pending: item.classList.contains('pending'),
      // While sending, the web page adds a clock mark after the time.
      time: (item.querySelector('small')?.firstChild?.textContent || '').trim(),
      tick: item.querySelector('.tick') ? item.querySelector('.tick.read') ? 'read' as const : 'sent' as const : '' as const,
    } : { kind: item.classList.contains('day-sep') ? 'day' as const : 'empty' as const, body: item.textContent || '' }),
    draft: box?.value || '',
    placeholder: box?.placeholder || '',
    canWrite: !!box,
  };
}

function mapState(main: Element) {
  const statuses = [...main.querySelectorAll('.map-status-selector .segmented-selector-option')];
  return {
    title: textOf(main, '.page-heading h1'),
    filter: Math.max(0, statuses.findIndex(b => b.classList.contains('active'))),
    satellite: !!main.querySelector('.map-layers button:nth-child(2).active'),
    canEdit: !!main.querySelector('.map-missing .text-btn'),
  };
}

function walletState(root: Element) {
  return {
    balance: textOf(root, '.sw-hero-main strong'),
    loading: !!root.querySelector<HTMLButtonElement>('.sw-hero-top button')?.disabled,
    // The wallet's own error sits outside the cards; a purchase error sits inside the Top up card.
    error: textOf(root, ':scope > .sw-error'),
    tip: textOf(root, '.sw-tip'),
    note: textOf(root, '.sw-note'),
    notice: textOf(root, '.sw-notice'),
    purchaseError: textOf(root, '.sw-card > .sw-error'),
    empty: root.querySelector('.sw-history') ? '' : [...root.querySelectorAll('.sw-card')].at(-1)?.querySelector(':scope > p')?.textContent || '',
    packs: [...root.querySelectorAll('.sw-pack')].map(pack => {
      const button = pack.querySelector('button');
      return { coins: textOf(pack, 'strong'), label: button?.textContent || '', disabled: !!button?.disabled };
    }),
    history: [...root.querySelectorAll('.sw-history li')].map(row => ({ title: textOf(row, 'strong'), when: textOf(row, 'small'), amount: textOf(row, 'b'), added: row.classList.contains('added') })),
  };
}

function settingsState(root: Element) {
  const rows = [...root.querySelectorAll('.ss-section .ss-row')], switches = [...root.querySelectorAll('.ss-switch')];
  const avatar = root.querySelector('.ss-profile .avatar');
  return {
    title: textOf(root.closest('main')!, '.page-heading h1'),
    signOut: textOf(root, ':scope > .ss-logout'),
    profile: {
      photo: avatar?.querySelector('img')?.getAttribute('src') || '',
      initial: ownText(avatar),
      name: textOf(root, '.ss-name-row strong'),
      role: textOf(root, '.ss-badge'),
      lines: [...root.querySelectorAll('.ss-details p')].map(p => p.textContent || ''),
      edit: textOf(root, '.ss-profile .ss-outline'),
      error: textOf(root, '.ss-profile .avatar-edit .error'),
    },
    sections: [...root.querySelectorAll('.ss-section')].map(section => ({
      title: textOf(section, 'h2'),
      items: [...section.querySelector('.ss-card')?.children || []].map(row => {
        if (row.classList.contains('ss-note')) return { note: row.textContent || '', error: row.classList.contains('error') };
        const toggle = row.querySelector<HTMLButtonElement>('.ss-switch');
        return {
          row: rows.indexOf(row),
          label: textOf(row, '.ss-row-body b'),
          caption: textOf(row, '.ss-row-body small'),
          value: textOf(row, '.ss-value'),
          count: textOf(row, '.ss-count'),
          icon: [...row.querySelector('.ss-row-icon svg')?.classList || []].find(name => name.startsWith('lucide-'))?.slice(7) || '',
          danger: !!row.querySelector('.ss-row-icon.danger'),
          soon: row.classList.contains('soon'),
          clickable: row.tagName === 'BUTTON',
          toggle: toggle ? { index: switches.indexOf(toggle), on: toggle.getAttribute('aria-checked') === 'true', disabled: toggle.disabled } : null,
        };
      }),
    })),
  };
}

const labelOf = (element: Element | null) => element?.getAttribute('aria-label') || '';

function airaaState(panel: Element) {
  const input = panel.querySelector<HTMLInputElement>('.sa-input input');
  const clear = panel.querySelector<HTMLButtonElement>('.sa-clear');
  const language = panel.querySelector<HTMLButtonElement>('.sa-head .sa-voice-lang');
  const mic = panel.querySelector('.sa-mic');
  const starters = panel.querySelector('.sa-try');
  return {
    title: textOf(panel, '.sa-head strong'),
    subtitle: textOf(panel, '.sa-head small'),
    clear: clear ? { label: labelOf(clear), text: clear.textContent || '', disabled: clear.disabled } : null,
    language: { label: labelOf(language), text: language?.textContent || '', disabled: !!language?.disabled },
    rows: [...panel.querySelectorAll('.sa-messages > .sa-row')].map(row => {
      const speaker = row.querySelector('.sa-speaker');
      return {
        from: row.classList.contains('user') ? 'user' as const : 'bot' as const,
        text: textOf(row, '.sa-bubble'),
        note: textOf(row, '.sa-ai-note'),
        speaker: speaker ? { label: labelOf(speaker), on: speaker.classList.contains('on') } : null,
        cards: [...row.querySelectorAll('.sa-card')].map(card => ({
          link: card.classList.contains('sa-card-link') ? card.getAttribute('title') || '' : '',
          photo: card.querySelector('img')?.getAttribute('src') || '',
          title: textOf(card, '.sa-card-copy b'),
          details: [...card.querySelectorAll('.sa-card-copy small:not(.sa-other)')].map(e => e.textContent || ''),
          other: textOf(card, '.sa-other'),
          price: textOf(card, ':scope > strong'),
        })),
      };
    }),
    busy: !!panel.querySelector('.sa-typing'),
    starters: starters ? { title: textOf(starters, 'strong'), items: [...starters.querySelectorAll('button')].map(b => b.textContent || '') } : null,
    chips: [...panel.querySelectorAll('.sa-chips button')].map(b => b.textContent || ''),
    notes: [...panel.querySelectorAll('.sa-voice-note')].map(e => e.textContent || ''),
    draft: input?.value || '',
    placeholder: input?.placeholder || '',
    inputLabel: labelOf(input),
    listening: !!input?.readOnly,
    mic: mic ? { label: labelOf(mic) } : null,
    sendLabel: labelOf(panel.querySelector('.sa-input button[type=submit]')),
  };
}

// The rest of what every screen is drawn with: the seller's choices.
function shared() {
  const rates = stored('currency-rates-v1');
  return {
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' as const : 'light' as const,
    language: stored('seller-language') || 'en',
    currency: stored('seller-currency') || 'INR',
    rates: rates ? JSON.parse(rates) : null,
  };
}

// The page has its records: it is neither loading nor showing its sign-in form.
const opened = () => { const page = document.querySelector('.workspace-page'); return !!page && !page.querySelector(':scope > .loading, :scope > .signin-page'); };

function read(): ModuleSlot | null {
  if (!opened()) return null;
  // Airaa covers the whole screen, over whichever page opened it.
  const panel = document.querySelector('.sa-panel');
  if (panel && !document.querySelector('dialog[open]')) return {
    page: 'airaa', airaa: airaaState(panel), area: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }, assistant: null,
    tab: 0, map: null, settings: null, wallet: null, chat: null, chats: null, list: null, newViews: [], toast: '', photo: '', photoError: '', ...shared(),
  };
  const profile = document.querySelector('.profile-page');
  // Research: Legal search and Investment scenarios have native screens; Plot references stays the web page.
  const research = document.querySelector('.research-selector');
  const tab = research ? [...research.querySelectorAll('button')].findIndex(b => b.classList.contains('active')) : -1;
  const chat = document.querySelector('.chat-page');
  const wallet = document.querySelector('.seller-wallet');
  const settings = document.querySelector('.ss-page') ? null : document.querySelector('.ss-settings');
  const main = chat?.closest('main') || wallet?.closest('main') || settings?.closest('main') || document.querySelector('.property-map')?.closest('main') || document.querySelector('.chat-filters')?.closest('main') || document.querySelector('main.reports-page, main.documents-page') || profile?.closest('main') || document.querySelector('.sc-tiles')?.closest('main') || document.querySelector('main.overview-page .metrics')?.closest('main') || document.querySelector('.property-status-selector')?.closest('main') || (tab > 0 ? research!.closest('main') : null);
  if (!main) return null;
  const header = document.querySelector('.app-header')?.getBoundingClientRect();
  const nav = document.querySelector('.mobile-nav')?.getBoundingClientRect();
  const top = chat ? 0 : header?.bottom ?? 0;
  const bottom = !chat && nav && nav.height ? nav.top : window.innerHeight;
  const assistant = document.querySelector('.sa-fab');
  // Anything of Seller Studio's own on top of the page area means a menu or dialog is open.
  const covered = [0.1, 0.5, 0.9].some(fx => [0.15, 0.5, 0.75].some(fy => {
    const hit = document.elementFromPoint(window.innerWidth * fx, top + (bottom - top) * fy);
    return !!hit && !main.contains(hit) && !assistant?.contains(hit) && hit !== document.body && hit !== document.documentElement && !hit.contains(main);
  }));
  if (covered || document.querySelector('dialog[open]')) return null;
  return {
    airaa: null,
    tab,
    // "+3 new" views on a card depends on what this seller has already opened, which the web page keeps.
    map: main.querySelector('.property-map') ? mapState(main) : null,
    settings: settings ? settingsState(settings) : null,
    wallet: wallet ? walletState(wallet) : null,
    chat: chat ? openChat(chat) : null,
    chats: !chat && main.querySelector('.chat-filters') ? chatList(main) : null,
    list: main.querySelector('.property-status-selector') ? propertyList(main) : null,
    newViews: main.classList.contains('overview-page') ? [...main.querySelectorAll('.property-grid .property-card')].map(card => card.querySelector('.stat-new')?.textContent || '') : [],
    page: chat ? 'chat' : wallet ? 'wallet' : settings ? 'settings' : main.querySelector('.property-map') ? 'map' : main.querySelector('.chat-filters') ? 'chats' : tab > 0 ? 'research' : profile ? 'profile' : main.querySelector('.sc-tiles') ? 'calculator' : main.classList.contains('overview-page') ? 'overview' : main.querySelector('.property-status-selector') ? 'properties' : main.classList.contains('documents-page') ? 'documents' : 'reports',
    // Seller Studio's short messages would be hidden behind the native screen, so the app shows them.
    toast: document.querySelector('.toast')?.textContent || '',
    photo: profile?.querySelector('img.avatar-photo')?.getAttribute('src') || '',
    photoError: profile?.querySelector('.avatar-edit .error')?.textContent || '',
    area: { x: 0, y: top, width: window.innerWidth, height: bottom - top },
    assistant: assistant ? box(assistant) : null,
    ...shared(),
  };
}

const iconOf = (element: Element) => [...element.querySelector('svg')?.classList || []].find(name => name.startsWith('lucide-'))?.slice(7) || '';

// The bars are drawn natively unless the page has put something of its own over them.
function chrome(): Chrome | null {
  if (document.querySelector('dialog[open], .sa-panel, .chat-page')) return null;
  const drawer = document.querySelector('.sidebar.show');
  const clear = (part: Element | null) => {
    const r = part?.getBoundingClientRect();
    if (!part || !r || !r.height) return false;
    return [0.15, 0.4, 0.85].every(fx => {
      const hit = document.elementFromPoint(r.x + r.width * fx, r.y + r.height / 2);
      // The side menu and its shade are drawn natively too, over the bars.
      return !hit || part.contains(hit) || !!hit.closest('.sidebar, .scrim, .sa-fab, .toast');
    });
  };
  const header = document.querySelector('.app-header'), nav = document.querySelector('.mobile-nav');
  const top = clear(header), bottom = clear(nav);
  const fab = document.querySelector('.sa-fab');
  const fabBox = fab ? box(fab) : null;
  // The app keeps the page's button from being tapped; it is made findable for a moment to see whether something covers it.
  (fab as HTMLElement | null)?.style.setProperty('pointer-events', 'auto', 'important');
  const fabHit = fabBox ? document.elementFromPoint(fabBox.x + fabBox.width / 2, fabBox.y + fabBox.height / 2) : null;
  (fab as HTMLElement | null)?.style.removeProperty('pointer-events');
  return {
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    top: top ? { height: header!.getBoundingClientRect().height, label: textOf(header!, '.menu-label'), bell: labelOf(header!.querySelector('.notification')), dot: !!header!.querySelector('.notification > span') } : null,
    nav: bottom ? { top: nav!.getBoundingClientRect().y, height: nav!.getBoundingClientRect().height, items: [...nav!.querySelectorAll('button')].map(b => ({ label: textOf(b, 'span'), icon: iconOf(b), active: b.classList.contains('active') })) } : null,
    drawer: drawer ? {
      logo: drawer.querySelector('.brand img')?.getAttribute('src') || '',
      name: textOf(drawer, '.drawer-user strong'), email: textOf(drawer, '.drawer-user small'),
      items: [...drawer.querySelectorAll('nav button')].map(b => ({ label: textOf(b, 'span'), icon: iconOf(b), active: b.classList.contains('active'), counts: [...b.querySelectorAll('b')].map(c => c.textContent || '') })),
    } : null,
    assistant: fabBox && fabHit && (fab!.contains(fabHit) || fabHit.closest('.sidebar, .scrim')) ? fabBox : null,
  };
}

export function reportSlot(send: (message: string) => void) {
  let last = '';
  const check = () => {
    let screen: ModuleSlot | null = null, bars: Chrome | null = null;
    try { screen = read(); } catch { /* keep the web page */ }
    try { bars = chrome(); } catch { /* keep the web bars */ }
    const page = document.querySelector('.workspace-page');
    const next = JSON.stringify({ screen, chrome: bars, loading: !page || !!page.querySelector(':scope > .loading'), signIn: !!page?.querySelector(':scope > .signin-page'), language: stored('seller-language') || 'en', currency: stored('seller-currency') || 'INR' });
    if (next !== last) { last = next; send(MODULE_PREFIX + next); }
  };
  const timer = setInterval(check, 250);
  // A tap (such as opening the menu) shows at once rather than at the next tick.
  const soon = () => { setTimeout(check, 0); };
  document.addEventListener('click', soon, true);
  check();
  return () => { clearInterval(timer); document.removeEventListener('click', soon, true); };
}
