// Reads an assistant message aloud with the phone's (or browser's) own voices. No API key; some browser voices work online.
// Used by AssistantChat.tsx, and by SellerView.native.tsx for Seller Studio, whose page cannot speak inside the phone app.
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { spokenLang, spokenParts, type SpokenLang } from '../../shared/spoken-text';

export type SpeakError = 'no-voice' | 'failed';
export type SpeakSession = { cancel: () => void };
type SpeechPackage = typeof import('expo-speech');
const locales: Record<SpokenLang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
let loaded: SpeechPackage | null | undefined;

// App builds made before this was added do not contain the native module, and importing the package there would crash the app.
function speech() {
  if (loaded === undefined) {
    const present = Platform.OS === 'web' ? typeof window !== 'undefined' && 'speechSynthesis' in window : !!requireOptionalNativeModule('ExpoSpeech');
    loaded = present ? (require('expo-speech') as SpeechPackage) : null;
  }
  return loaded;
}
export function speakAvailable() { try { return !!speech(); } catch { return false; } }

// Reads the whole message. onEnd is called once when it finishes or cannot be read; it is not called after cancel().
export function startSpeaking(text: string, onEnd: (error?: SpeakError) => void): SpeakSession {
  const engine = speech();
  let done = false;
  const finish = (error?: SpeakError) => { if (done) return; done = true; onEnd(error); };
  async function begin() {
    if (!engine) return finish('failed');
    void engine.stop();
    const lang = spokenLang(text), parts = spokenParts(text);
    // A browser with no voices at all never answers, so do not wait for it forever.
    const voices = await Promise.race([engine.getAvailableVoicesAsync().catch(() => []), new Promise<[]>(resolve => setTimeout(() => resolve([]), 2500))]);
    if (done) return;
    const code = (voice: { language: string }) => voice.language.toLowerCase().replace('_', '-');
    const matching = voices.filter(voice => code(voice).split('-')[0] === lang);
    if (!matching.length && (voices.length || Platform.OS === 'web')) return finish('no-voice');
    const voice = Platform.OS === 'web' ? (matching.find(x => code(x) === locales[lang].toLowerCase()) ?? matching[0]).identifier : undefined;
    const next = (index: number) => {
      if (done) return;
      if (index >= parts.length) return finish();
      engine.speak(parts[index], { language: locales[lang], voice, onDone: () => next(index + 1), onStopped: () => finish(), onError: () => finish('failed') });
    };
    next(0);
  }
  begin().catch(() => finish('failed'));
  return { cancel() { if (done) return; done = true; void engine?.stop(); } };
}

// Messages from the Seller Studio page: "agentmart:speak:start:<session>:<text>" and "agentmart:speak:cancel:<session>".
export function speakRequest(message: string) {
  const match = /^agentmart:speak:(?:start:(\d{1,9}):([\s\S]{1,4000})|cancel:(\d{1,9}))$/.exec(message);
  return match ? { id: Number(match[1] ?? match[3]), text: match[2] as string | undefined } : undefined;
}
