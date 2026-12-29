'use client';

import { useEffect, useRef } from 'react';

export type SegmentOption = {
  value: string;
  label: string;
  count?: number;
};

type SegmentedSelectorProps = {
  options: SegmentOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
};

export default function SegmentedSelector({ options, value, onChange, ariaLabel, className = '' }: SegmentedSelectorProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const activeOption = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const container = scroller.current;
    const active = activeOption.current;
    if (!container || !active) return;

    const left = active.offsetLeft;
    const right = left + active.offsetWidth;
    if (left < container.scrollLeft) container.scrollTo({ left, behavior: 'smooth' });
    else if (right > container.scrollLeft + container.clientWidth) {
      container.scrollTo({ left: right - container.clientWidth, behavior: 'smooth' });
    }
  }, [value]);

  return (
    <div ref={scroller} className={`segmented-selector ${className}`.trim()} role="group" aria-label={ariaLabel}>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={selected ? activeOption : undefined}
            type="button"
            className={`segmented-selector-option${selected ? ' active' : ''}`}
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
          >
            <span className="segmented-selector-label">{option.label}</span>
            {option.count !== undefined && <span className="segmented-selector-count">{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
