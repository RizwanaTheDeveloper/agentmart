// Airaa's own text for Seller Studio, in English, Telugu and Hindi. The same wording as the web seller assistant
// (the former seller web assistant). Machine-assisted translation: have a native speaker review it before release.
import type { VoiceError } from '../../voice-input';

export type Lang = 'en' | 'te' | 'hi';

export type AssistantCopy = {
  welcome: string;
  tryAsking: string;
  starters: string[];
  title: string;
  subtitle: string;
  placeholder: string;
  message: string;
  send: string;
  typing: string;
  offline: string;
  unavailable: string;
  money: [string, string];
  month: string;
  openListing: string;
  other: string;
  aiNote: string;
  clear: string;
  confirmClear: string;
  open: string;
  back: string;
  speaker: { read: string; stop: string; noVoice: string; failed: string };
  voice: { speak: string; stop: string; listening: string; language: string; errors: Record<VoiceError, string> };
  balance: string;
  coins: string;
  spendHint: string;
};

export const ui: Record<Lang, AssistantCopy> = {
  en: {
    welcome: "Hi! I'm Airaa, your iSmart Realty assistant. Ask me how to do something in Seller Studio, or compare prices, like \"average price of plots in Guntur\".",
    tryAsking: 'Try asking',
    starters: ['How do I add a property?', 'How do I publish a listing?', 'Average price of plots', 'How do I share documents with a buyer?'],
    title: 'Airaa',
    subtitle: 'Help with Seller Studio and prices',
    placeholder: 'Ask a question',
    message: 'Message to Airaa',
    send: 'Send message',
    typing: 'Airaa is typing',
    offline: 'Cannot reach the server. Please try again.',
    unavailable: 'Airaa is unavailable right now.',
    money: ['Cr', 'L'],
    month: '/mo',
    openListing: 'Open in Properties',
    other: "Another seller's listing",
    aiNote: 'AI answer. It can be wrong, so check important details.',
    open: 'Open Airaa',
    back: 'Back',
    clear: 'Clear chat',
    confirmClear: 'Clear?',
    speaker: { read: 'Read aloud', stop: 'Stop reading', noVoice: 'This device has no {language} voice.', failed: 'This message could not be read aloud.' },
    voice: {
      speak: 'Ask by voice',
      stop: 'Stop listening',
      listening: 'Listening…',
      language: 'Voice language',
      errors: {
        permission: 'Allow microphone access in your settings to ask by voice.',
        'no-speech': "I didn't hear anything. Please try again.",
        network: 'Voice typing needs an internet connection.',
        language: 'This device cannot recognise speech in this language.',
        failed: 'Voice typing is not working right now. Please type your question.',
      },
    },
    balance: 'Balance',
    coins: 'coins',
    spendHint: 'Each reply after your free ones costs {cost} coins.',
  },
  te: {
    welcome: 'నమస్కారం! నేను Airaa, మీ iSmart Realty అసిస్టెంట్‌ని. Seller Studioలో ఏదైనా ఎలా చేయాలో అడగండి, లేదా ధరలు పోల్చమనండి, ఉదాహరణకు "గుంటూరులో ప్లాట్ల సగటు ధర".',
    tryAsking: 'ఇలా అడిగి చూడండి',
    starters: ['ఆస్తిని ఎలా జోడించాలి?', 'లిస్టింగ్‌ను ఎలా ప్రచురించాలి?', 'ప్లాట్ల సగటు ధర', 'కొనుగోలుదారుతో పత్రాలు ఎలా పంచుకోవాలి?'],
    title: 'Airaa',
    subtitle: 'Seller Studio, ధరల గురించి సహాయం',
    placeholder: 'ప్రశ్న అడగండి',
    message: 'Airaaకు సందేశం',
    send: 'సందేశం పంపండి',
    typing: 'Airaa టైప్ చేస్తోంది',
    offline: 'సర్వర్‌ను చేరుకోలేకపోయాం. మళ్లీ ప్రయత్నించండి.',
    unavailable: 'Airaa ప్రస్తుతం అందుబాటులో లేదు.',
    money: ['కోట్లు', 'లక్షలు'],
    month: '/నెల',
    openListing: 'ప్రాపర్టీలలో తెరవండి',
    other: 'మరో అమ్మకందారు లిస్టింగ్',
    aiNote: 'AI సమాధానం. తప్పు ఉండవచ్చు, ముఖ్యమైన వివరాలు సరిచూసుకోండి.',
    open: 'Airaaను తెరవండి',
    back: 'వెనుకకు',
    clear: 'చాట్ తొలగించండి',
    confirmClear: 'తొలగించాలా?',
    speaker: { read: 'చదివి వినిపించండి', stop: 'చదవడం ఆపండి', noVoice: 'ఈ పరికరంలో {language} వాయిస్ లేదు.', failed: 'ఈ సందేశాన్ని చదివి వినిపించలేకపోయాం.' },
    voice: {
      speak: 'మాట్లాడి అడగండి',
      stop: 'వినడం ఆపండి',
      listening: 'వింటున్నాను…',
      language: 'మాట్లాడే భాష',
      errors: {
        permission: 'మాట్లాడి అడగడానికి సెట్టింగ్‌లలో మైక్రోఫోన్ అనుమతి ఇవ్వండి.',
        'no-speech': 'ఏమీ వినిపించలేదు. మళ్లీ ప్రయత్నించండి.',
        network: 'వాయిస్ టైపింగ్‌కు ఇంటర్నెట్ కనెక్షన్ అవసరం.',
        language: 'ఈ పరికరం ఈ భాషలో మాటలను గుర్తించలేదు.',
        failed: 'వాయిస్ టైపింగ్ ప్రస్తుతం పనిచేయడం లేదు. దయచేసి మీ ప్రశ్నను టైప్ చేయండి.',
      },
    },
    balance: 'బ్యాలెన్స్',
    coins: 'కాయిన్లు',
    spendHint: 'ఉచిత ప్రశ్నల తర్వాత ప్రతి సమాధానానికి {cost} కాయిన్లు.',
  },
  hi: {
    welcome: 'नमस्ते! मैं Airaa हूँ, आपका iSmart Realty असिस्टेंट। मुझसे पूछिए कि Seller Studio में कोई काम कैसे करें, या कीमतों की तुलना करवाइए, जैसे "गुंटूर में प्लॉट की औसत कीमत"।',
    tryAsking: 'यह पूछकर देखें',
    starters: ['प्रॉपर्टी कैसे जोड़ें?', 'लिस्टिंग कैसे प्रकाशित करें?', 'प्लॉट की औसत कीमत', 'खरीदार के साथ दस्तावेज़ कैसे साझा करें?'],
    title: 'Airaa',
    subtitle: 'Seller Studio और कीमतों में मदद',
    placeholder: 'सवाल पूछें',
    message: 'Airaa को संदेश',
    send: 'संदेश भेजें',
    typing: 'Airaa लिख रहा है',
    offline: 'सर्वर से संपर्क नहीं हो पाया। फिर से कोशिश करें।',
    unavailable: 'Airaa अभी उपलब्ध नहीं है।',
    money: ['करोड़', 'लाख'],
    month: '/माह',
    openListing: 'प्रॉपर्टी में खोलें',
    other: 'दूसरे विक्रेता की लिस्टिंग',
    aiNote: 'AI का जवाब। यह ग़लत हो सकता है, ज़रूरी जानकारी जाँच लें।',
    open: 'Airaa खोलें',
    back: 'वापस',
    clear: 'चैट मिटाएँ',
    confirmClear: 'मिटाएँ?',
    speaker: { read: 'पढ़कर सुनाएँ', stop: 'पढ़ना बंद करें', noVoice: 'इस डिवाइस में {language} आवाज़ नहीं है।', failed: 'यह संदेश पढ़कर नहीं सुनाया जा सका।' },
    voice: {
      speak: 'बोलकर पूछें',
      stop: 'सुनना बंद करें',
      listening: 'सुन रहा हूँ…',
      language: 'बोलने की भाषा',
      errors: {
        permission: 'बोलकर पूछने के लिए सेटिंग में माइक्रोफ़ोन की अनुमति दें।',
        'no-speech': 'कुछ सुनाई नहीं दिया। फिर से कोशिश करें।',
        network: 'वॉइस टाइपिंग के लिए इंटरनेट कनेक्शन ज़रूरी है।',
        language: 'यह डिवाइस इस भाषा में बोली नहीं पहचान सकता।',
        failed: 'वॉइस टाइपिंग अभी काम नहीं कर रही है। कृपया अपना सवाल टाइप करें।',
      },
    },
    balance: 'बैलेंस',
    coins: 'कॉइन',
    spendHint: 'मुफ़्त सवालों के बाद हर जवाब {cost} कॉइन का है।',
  },
};

// The mic listens in the seller's language until another one is picked with the small button beside it.
export const voiceLangs: { value: Lang; short: string; name: string }[] = [
  { value: 'en', short: 'EN', name: 'English' },
  { value: 'te', short: 'తె', name: 'తెలుగు' },
  { value: 'hi', short: 'हि', name: 'हिन्दी' },
];

// Rupees the way the web seller assistant shows them: crore and lakh.
export function money(value: number, lang: Lang) {
  const words = ui[lang].money;
  if (value >= 1e7) return `₹${+(value / 1e7).toFixed(2)} ${words[0]}`;
  if (value >= 1e5) return `₹${+(value / 1e5).toFixed(2)} ${words[1]}`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}
