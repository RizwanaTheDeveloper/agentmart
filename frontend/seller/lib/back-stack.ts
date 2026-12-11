'use client';
import { useEffect, useRef } from 'react';

// The phone's back gesture inside the app. Seller Studio's pages, sheets and dialogs are not browser history, so the
// app asks the page to go back (window.__agentmartBack). Open layers close newest first; Studio then closes its own
// dialog, menu or drawer, then returns to Overview. Only when nothing is left does the app handle back itself.
type Layer = { close: () => void };
const layers: Layer[] = [];

export function useBackLayer(active: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!active) return;
    const layer = { close: () => latest.current() };
    layers.push(layer);
    return () => { const index = layers.indexOf(layer); if (index >= 0) layers.splice(index, 1); };
  }, [active]);
}

export function closeTopLayer() {
  const layer = layers[layers.length - 1];
  if (!layer) return false;
  layer.close();
  return true;
}
