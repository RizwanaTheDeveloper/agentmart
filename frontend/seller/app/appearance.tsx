'use client';
import { useEffect } from 'react';
import { useSellerLanguage, useSellerTheme, useSystemPrefersDark } from '../lib/seller-preferences';
import { loadTranslations, requestTranslation, translateText } from '../lib/seller-i18n';

// Keeps <html data-theme> and <html lang> in step with the seller's Settings, and shows Seller Studio in the chosen language.
//
// Translation works on the rendered page: every text node and every placeholder, aria-label, title and alt attribute whose
// English text is in the dictionary (lib/seller-i18n.ts) is shown in Telugu or Hindi. The English original is remembered,
// so switching back restores it, and text React changes later is translated again. What the seller types (input values,
// textarea text) and anything inside translate="no" are left alone; an input's placeholder and label are translated.
const ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'alt'];
// Elements whose text is never translated (their attributes still are, except inside translate="no").
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);

// Called when the server has translated new text: the page is translated again.
let refresh = () => {};
function translateOrAsk(original: string, lang: string) {
  const hit = translateText(original, lang);
  if (hit === null) requestTranslation(original, lang, refresh);
  return hit;
}

const textOriginal = new WeakMap<Text, string>(), textShown = new WeakMap<Text, string>();
const attrOriginal = new WeakMap<Element, Map<string, string>>(), attrShown = new WeakMap<Element, Map<string, string>>();

function skipped(element: Element | null, text = true) {
  for (let el = element; el; el = el.parentElement) {
    if ((text && SKIP.has(el.tagName)) || el.getAttribute('translate') === 'no' || (el as HTMLElement).isContentEditable) return true;
  }
  return false;
}

// React writes "5 of {total}" as several text nodes side by side. When the whole sentence is known it is shown in the first
// of them and the others are left empty; each node still remembers its own English, so React's updates keep working.
function translateSentence(node: Text, lang: string) {
  const parent = node.parentNode;
  if (!parent || parent.childNodes.length < 2) return false;
  const nodes: Text[] = [];
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) nodes.push(child as Text);
    else if (child.nodeType !== Node.COMMENT_NODE) return false;
  }
  if (nodes.length < 2) return false;
  for (const item of nodes) if (textShown.get(item) !== (item.nodeValue ?? '')) textOriginal.set(item, item.nodeValue ?? '');
  const hit = lang === 'en' ? null : translateText(nodes.map(item => textOriginal.get(item) ?? '').join(''), lang);
  if (hit === null) return false;
  nodes.forEach((item, index) => {
    const next = index ? '' : hit;
    if (item.nodeValue !== next) item.nodeValue = next;
    textShown.set(item, next);
  });
  return true;
}

function translateNode(node: Text, lang: string) {
  if (translateSentence(node, lang)) return;
  const current = node.nodeValue ?? '';
  // Text that differs from what we last showed was written by React (or never seen): it is the new English original.
  if (textShown.get(node) !== current) textOriginal.set(node, current);
  const original = textOriginal.get(node) ?? current;
  const next = lang === 'en' ? original : translateOrAsk(original, lang) ?? original;
  if (next !== current) node.nodeValue = next;
  textShown.set(node, next);
}

function translateAttributes(element: Element, lang: string) {
  for (const name of ATTRIBUTES) {
    const current = element.getAttribute(name);
    if (current === null) continue;
    const originals = attrOriginal.get(element) ?? new Map<string, string>(), shown = attrShown.get(element) ?? new Map<string, string>();
    attrOriginal.set(element, originals); attrShown.set(element, shown);
    if (shown.get(name) !== current) originals.set(name, current);
    const original = originals.get(name) ?? current;
    const next = lang === 'en' ? original : translateOrAsk(original, lang) ?? original;
    if (next !== current) element.setAttribute(name, next);
    shown.set(name, next);
  }
}

function translateTree(root: Node, lang: string) {
  if (root.nodeType === Node.TEXT_NODE) { if (!skipped(root.parentElement)) translateNode(root as Text, lang); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  if (skipped(root as Element, false)) return;
  translateAttributes(root as Element, lang);
  if (SKIP.has((root as Element).tagName)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: node => node.nodeType === Node.ELEMENT_NODE && (node as Element).getAttribute('translate') === 'no' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) { if (!SKIP.has(node.parentElement?.tagName || '')) translateNode(node as Text, lang); }
    else translateAttributes(node as Element, lang);
  }
}

export default function Appearance() {
  const [theme] = useSellerTheme();
  const [lang] = useSellerLanguage();
  const prefersDark = useSystemPrefersDark();
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#19131F' : '#2E2945');
    // Inside the iSmart Realty app, the strip under this page (behind the phone's buttons) takes the same theme.
    const message = `agentmart:theme:${dark ? 'dark' : 'light'}`, app = (window as { ReactNativeWebView?: { postMessage: (text: string) => void } }).ReactNativeWebView;
    if (app) app.postMessage(message); else if (window.parent !== window) window.parent.postMessage(message, '*');
  }, [dark]);

  useEffect(() => {
    document.documentElement.lang = lang;
    let active = true, observer: MutationObserver | null = null, frame = 0;
    // The chosen language's dictionary is downloaded on demand; English shows at once and is replaced when it arrives.
    loadTranslations(lang).then(() => {
      if (!active) return;
      refresh = () => { if (active) translateTree(document.body, lang); };
      translateTree(document.body, lang);
      if (lang === 'en' && !document.body.dataset.translated) return;
      document.body.dataset.translated = '1';
      // Translate whatever React (or the map) adds or changes from now on, once per frame.
      const pending = new Set<Node>();
      const flush = () => { frame = 0; for (const node of pending) if (node.isConnected) translateTree(node, lang); pending.clear(); };
      observer = new MutationObserver(records => {
        for (const record of records) {
          if (record.type === 'childList') record.addedNodes.forEach(node => pending.add(node));
          else pending.add(record.target);
        }
        if (!frame) frame = requestAnimationFrame(flush);
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    });
    return () => { active = false; observer?.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, [lang]);

  return null;
}
