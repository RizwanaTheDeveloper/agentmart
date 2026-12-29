'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export type PillOption = { value: string; label: string; icon?: ReactNode };

// A pill-shaped dropdown with its own styled menu (property-toolbar.css). It replaces a native <select>,
// whose phone picker cannot be styled. The menu closes on a choice, a tap outside it, or Escape.
export function PillSelect({ label, value, options, onChange }: { label: string; value: string; options: PillOption[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value) || options[0];
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return <div className={'pill-select' + (open ? ' open' : '')} ref={ref}>
    <button type="button" className="pill-select-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current.label}`} onClick={() => setOpen(v => !v)}>
      <span className="pill-select-text">{current.label}</span><ChevronDown size={15} className="pill-chev" aria-hidden="true" />
    </button>
    {open && <div className="pill-menu" role="listbox" aria-label={label}>
      {options.map(o => {
        const selected = o.value === value;
        return <button type="button" key={o.value} role="option" aria-selected={selected} className={selected ? 'selected' : ''} onClick={() => { onChange(o.value); setOpen(false); }}>
          {o.icon && <span className="pill-opt-icon" aria-hidden="true">{o.icon}</span>}
          <span className="pill-opt-label">{o.label}</span>
          {selected && <Check size={16} className="pill-opt-check" aria-hidden="true" />}
        </button>;
      })}
    </div>}
  </div>;
}
