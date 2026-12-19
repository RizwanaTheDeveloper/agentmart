// Voice typing for Airaa, the iSmart Realty assistant: the phone's (or browser's) own speech recognition turns speech into text.
// No API key. The phone or browser may send the audio to its speech provider (usually Google or Apple).
// Used by AssistantChat.tsx, and by SellerView.native.tsx for Seller Studio, whose web page cannot use the microphone itself.
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type VoiceLang = 'en' | 'te' | 'hi' | 'ta' | 'kn' | 'bn' | 'ml' | 'gu' | 'mr' | 'pa' | 'or' | 'as' | 'ur';
export type VoiceError = 'permission' | 'no-speech' | 'network' | 'language' | 'failed';
export type VoiceSession = { stop: () => void; cancel: () => void };

const locales: Record<VoiceLang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN', bn: 'bn-IN', ml: 'ml-IN', gu: 'gu-IN', mr: 'mr-IN', pa: 'pa-IN', or: 'or-IN', as: 'as-IN', ur: 'ur-IN' };
type SpeechPackage = typeof import('expo-speech-recognition');
let loaded: SpeechPackage['ExpoSpeechRecognitionModule'] | null | undefined;

// App builds made before voice typing was added (and Expo Go) do not contain the native module, and importing the package there
// would crash the app. So check for the module first and load the package only when it exists.
function speech() {
  if (loaded === undefined) {
    const present = Platform.OS === 'web' || !!requireOptionalNativeModule('ExpoSpeechRecognition');
    loaded = present ? (require('expo-speech-recognition') as SpeechPackage).ExpoSpeechRecognitionModule : null;
  }
  return loaded;
}

export function voiceAvailable() {
  if (Platform.OS === 'web' && (typeof window === 'undefined' || !window.isSecureContext)) return false;
  try { return !!speech()?.isRecognitionAvailable(); } catch { return false; }
}

function voiceError(code: string): VoiceError {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'permission';
  if (code === 'no-speech' || code === 'speech-timeout') return 'no-speech';
  if (code === 'network') return 'network';
  if (code === 'language-not-supported') return 'language';
  return 'failed';
}

// Listens to one spoken question. onText receives everything heard so far, each time it changes. onEnd is called once, with an
// error if there was one. After cancel(), neither is called again.
export function startVoice(lang: VoiceLang, handlers: { onText: (text: string) => void; onEnd: (error?: VoiceError) => void }): VoiceSession {
  const recognizer = speech();
  let done = false, requested = false, started = false;
  let subscriptions: { remove: () => void }[] = [];
  function close() { done = true; subscriptions.forEach(x => x.remove()); subscriptions = []; }
  function finish(error?: VoiceError) { if (done) return; close(); handlers.onEnd(error); }
  async function begin() {
    if (!recognizer) return finish('failed');
    // Browsers ask for the microphone themselves.
    if (Platform.OS !== 'web') {
      const permission = await recognizer.requestPermissionsAsync();
      if (done) return;
      if (!permission.granted) return finish('permission');
    }
    subscriptions = [
      recognizer.addListener('start', () => { started = true; }),
      recognizer.addListener('result', event => { const text = event.results[0]?.transcript?.trim(); if (!done && text) handlers.onText(text); }),
      // Before "start", an "aborted" or "end" event belongs to an earlier session that was cancelled.
      recognizer.addListener('error', event => { if (event.error !== 'aborted') finish(voiceError(event.error)); else if (started) finish(); }),
      recognizer.addListener('end', () => { if (started) finish(); }),
    ];
    requested = true;
    recognizer.start({ lang: locales[lang], interimResults: true, continuous: false, maxAlternatives: 1 });
  }
  begin().catch(() => finish('failed'));
  return {
    stop() {
      if (done) return;
      if (!started) { if (requested) recognizer?.abort(); finish(); return; }
      recognizer?.stop();
      // Normally the last words and "end" follow at once; do not keep the button waiting if they never come.
      setTimeout(() => finish(), 4000);
    },
    cancel() {
      if (done) return;
      close();
      if (requested) recognizer?.abort();
    },
  };
}

// Messages from the Seller Studio page: "agentmart:voice:start:<lang>:<session>", "agentmart:voice:stop:<session>" and
// "agentmart:voice:cancel:<session>". Returns undefined for any other or malformed message.
export function voiceRequest(message: string) {
  const match = /^agentmart:voice:(?:start:(en|te|hi)|(stop|cancel)):(\d{1,9})$/.exec(message);
  if (!match) return undefined;
  return { action: (match[2] || 'start') as 'start' | 'stop' | 'cancel', lang: match[1] as VoiceLang | undefined, id: Number(match[3]) };
}
