'use client';
// The buyer app's advertisement slideshow (frontend/buyer/src/BuyerAd.tsx) for Seller Studio: the same banners, link, timing and spacing.
import { useEffect, useRef, useState } from 'react';
import { ONE_ACRE_BUY_LAND_URL } from '../lib/constants';

const banners = [
  { image: '/ads/apartments-banner.jpg', title: 'Find your next home' },
  { image: '/ads/homes-banner.jpg', title: 'Space to live more' },
  { image: '/ads/plots-banner.jpg', title: 'Land for your plans' },
  { image: '/ads/commercial-banner.jpg', title: 'Room for your business' },
] as const;
const advertiserUrl = ONE_ACRE_BUY_LAND_URL;
const slideMs = 4000;

// Cards between banners: 4, then 6, 6, and 8 each time after that, as in the buyer app. So banners follow cards 4, 10, 16, 24, 32 and so on.
const firstGaps = [4, 6, 6], laterGap = 8;
export const firstAdAfter = firstGaps[0];
// Which banner (0, 1, 2...) comes right after this many cards, or -1 for none.
export function adAfter(cards: number) {
  let at = 0;
  for (let ad = 0; at < cards; ad++) {
    at += firstGaps[ad] ?? laterGap;
    if (at === cards) return ad;
  }
  return -1;
}

// A slideshow that moves by itself and can be swiped or scrolled. It pauses while the pointer, a finger or keyboard focus is on it,
// and stays still for people who turned off animations. The index picks the first banner, so ads down the page differ.
export default function SellerAd({ index = 0, t = (s: string) => s }: { index?: number; t?: (s: string) => string }) {
  const track = useRef<HTMLDivElement>(null), held = useRef(false);
  const [active, setActive] = useState(0);
  const count = banners.length;
  const slides = Array.from({ length: count }, (_, i) => banners[(index + i) % count]);

  const go = (i: number, smooth = true) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      const el = track.current;
      if (!el || held.current || document.hidden || !el.clientWidth) return;
      const now = Math.round(el.scrollLeft / el.clientWidth);
      go(now + 1 >= count ? 0 : now + 1, now + 1 < count);
    }, slideMs);
    return () => clearInterval(timer);
  }, [count]);

  return <section className="seller-ad" aria-label={t('Advertisement')}>
    <p className="seller-ad-label">{t('ADVERTISEMENT · iSMART REALTY')}</p>
    <div ref={track} className="seller-ad-track"
      onScroll={event => { const el = event.currentTarget; if (el.clientWidth) setActive(Math.round(el.scrollLeft / el.clientWidth) % count); }}
      onPointerEnter={() => { held.current = true; }} onPointerLeave={() => { held.current = false; }}
      onTouchStart={() => { held.current = true; }} onTouchEnd={() => { held.current = false; }}
      onFocus={() => { held.current = true; }} onBlur={() => { held.current = false; }}>
      {slides.map((banner, i) => <a key={banner.title} className="seller-ad-slide" href={advertiserUrl} target="_blank" rel="noopener noreferrer sponsored"
        aria-label={`${t(banner.title)}. ${t('Open the 1acre buy-land website in your browser')}`} aria-hidden={i !== active} tabIndex={i === active ? 0 : -1}>
        <img src={banner.image} alt="" width={1600} height={800} loading="lazy" decoding="async" />
      </a>)}
    </div>
    <div className="seller-ad-dots">
      {slides.map((banner, i) => <button key={banner.title} type="button" className={i === active ? 'on' : ''}
        aria-label={`${t('Show advertisement')} ${i + 1}`} aria-current={i === active} onClick={() => go(i)} />)}
    </div>
  </section>;
}
