// Voice typing for the Seller Studio assistant. In a browser it uses the browser's own speech recognition. Inside the iSmart Realty
// phone app that is not available to web pages, so the app listens instead (frontend/buyer/src/voice-input.ts) and sends back the text.
// No API key. The browser or phone may send the audio to its speech provider (usually Google or Apple).
export type VoiceLang='en'|'te'|'hi';
export type VoiceError='permission'|'no-speech'|'network'|'language'|'failed';
export type VoiceSession={stop:()=>void;cancel:()=>void};
type Handlers={onText:(text:string)=>void;onEnd:(error?:VoiceError)=>void};
type Recognizer={lang:string;interimResults:boolean;continuous:boolean;maxAlternatives:number;start:()=>void;stop:()=>void;abort:()=>void;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null};
type VoiceWindow={ReactNativeWebView?:{postMessage:(message:string)=>void};__AGENTMART_VOICE__?:boolean;SpeechRecognition?:new()=>Recognizer;webkitSpeechRecognition?:new()=>Recognizer};

const locales:Record<VoiceLang,string>={en:'en-IN',te:'te-IN',hi:'hi-IN'};
const page=()=>window as unknown as VoiceWindow;
let nextSession=1;

export function voiceAvailable(){
  if(typeof window==='undefined')return false;
  const w=page();
  // The app sets __AGENTMART_VOICE__ when it can listen. Older app builds do not, so the button stays hidden there.
  if(w.ReactNativeWebView)return w.__AGENTMART_VOICE__===true;
  return window.isSecureContext&&!!(w.SpeechRecognition||w.webkitSpeechRecognition);
}
function voiceError(code:string):VoiceError{
  return code==='not-allowed'||code==='service-not-allowed'?'permission':code==='no-speech'?'no-speech':code==='network'?'network':code==='language-not-supported'?'language':'failed';
}

// Listens to one spoken question. onText receives everything heard so far, each time it changes. onEnd is called once, with an
// error if there was one. After cancel(), neither is called again.
export function startVoice(lang:VoiceLang,handlers:Handlers):VoiceSession{
  return page().ReactNativeWebView?startInApp(lang,handlers):startInBrowser(lang,handlers);
}

function startInApp(lang:VoiceLang,{onText,onEnd}:Handlers):VoiceSession{
  const app=page().ReactNativeWebView!,id=nextSession++;let done=false;
  const close=()=>{done=true;window.removeEventListener('agentmart:voice',receive)};
  function receive(event:Event){
    const detail=(event as CustomEvent<{id:number;text?:string;end?:boolean;error?:VoiceError}>).detail;
    if(done||detail?.id!==id)return;
    if(detail.text)onText(detail.text);
    if(detail.end){close();onEnd(detail.error)}
  }
  window.addEventListener('agentmart:voice',receive);
  app.postMessage(`agentmart:voice:start:${lang}:${id}`);
  return{stop(){if(!done)app.postMessage(`agentmart:voice:stop:${id}`)},cancel(){if(done)return;close();app.postMessage(`agentmart:voice:cancel:${id}`)}};
}

function startInBrowser(lang:VoiceLang,{onText,onEnd}:Handlers):VoiceSession{
  const w=page(),Recognition=(w.SpeechRecognition||w.webkitSpeechRecognition)!,recognizer=new Recognition();let done=false;
  const finish=(error?:VoiceError)=>{if(done)return;done=true;onEnd(error)};
  recognizer.lang=locales[lang];recognizer.interimResults=true;recognizer.continuous=false;recognizer.maxAlternatives=1;
  recognizer.onresult=e=>{const text=Array.from(e.results,r=>r[0]?.transcript||'').join('').trim();if(!done&&text)onText(text)};
  recognizer.onerror=e=>finish(e.error==='aborted'?undefined:voiceError(e.error));
  recognizer.onend=()=>finish();
  try{recognizer.start()}catch{queueMicrotask(()=>finish('failed'))}
  return{stop(){if(!done)recognizer.stop()},cancel(){if(done)return;done=true;recognizer.abort()}};
}
