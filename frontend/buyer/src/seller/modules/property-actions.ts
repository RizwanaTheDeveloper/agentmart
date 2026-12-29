// What the Properties screen can ask for. The first set operates the web page underneath (DOM view);
// the web-free route gives the screen its own.
import { clickNth } from './chat-scripts';

export type FilterActions = { close: () => void; clear: () => void; apply: () => void; chip: (index: number) => void; type: (index: number, value: string) => void; choose: (index: number, option: number) => void };
export type PropertyActions = FilterActions & {
  add: () => void; open: (id: string, listRow: boolean) => void; status: (index: number) => void; search: (value: string) => void;
  pickType: (index: number) => void; pickSort: (index: number) => void; filters: () => void; layout: (index: number) => void;
};

// Types into a web input the way a keyboard would, so React notices.
const typeInto = (selector: string, index: number, value: string) => `(()=>{const i=document.querySelectorAll(${JSON.stringify(selector)})[${index}];if(!i)return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(value)});i.dispatchEvent(new Event('input',{bubbles:true}))})()`;
// Opens one of the web page's drop-downs and picks a choice from it.
const pick = (area: string, menu: number, index: number) => `(()=>{${clickNth(`${area} .pill-select-btn`, menu)};setTimeout(()=>{${clickNth(`${area} .pill-menu button`, index)}},60)})()`;

export const webPropertyActions = (run: (script: string) => void): PropertyActions => ({
  add: () => run(clickNth('.workspace-page .page-heading .btn')),
  open: (id, listRow) => run(`document.querySelector('[data-id="'+CSS.escape(${JSON.stringify(id)})+'"] ${listRow ? '.c-prop .text-btn' : '.card-title'}')?.click()`),
  status: index => run(clickNth('.property-status-selector .segmented-selector-option', index)),
  search: value => run(typeInto('.prop-toolbar .search-field input', 0, value)),
  pickType: index => run(pick('.prop-toolbar', 0, index)),
  pickSort: index => run(pick('.prop-toolbar', 1, index)),
  filters: () => run(clickNth('.prop-toolbar .filter-toggle')),
  layout: index => run(clickNth('.view-toggle button', index)),
  close: () => run(clickNth('.filter-panel .fp-close')),
  clear: () => run(clickNth('.filter-panel .fp-clear')),
  apply: () => run(clickNth('.filter-panel .fp-apply')),
  chip: index => run(clickNth('.filter-panel .fp-chips button', index)),
  type: (index, value) => run(typeInto('.filter-panel .fp-field input', index, value)),
  choose: (index, option) => run(pick('.filter-panel', index, option)),
});
