// Reads an assistant message aloud. In a browser it uses the browser's own voices. Inside the iSmart Realty phone app web pages cannot
// speak, so the app reads it instead (frontend/buyer/src/speak.ts). No API key; some browser voices work online.
import {spokenLang,spokenParts,type SpokenLang} from '../../shared/spoken-text';
export type SpeakError='no-voice'|'failed';
export type SpeakSession={cancel:()=>void};
type SpeakWindow={ReactNativeWebView?:{postMessage:(message:string)=>void};__AGENTMART_SPEAK__?:boolean};
const locales:Record<SpokenLang,string>={en:'en-IN',te:'te-IN',hi:'hi-IN'};
const page=()=>window as unknown as SpeakWindow;
let nextSession=1;

export function speakAvailable(){
  if(typeof window==='undefined')return false;
  // The app sets __AGENTMART_SPEAK__ when it can speak. Older app builds do not, so the button stays hidden there.
  return page().ReactNativeWebView?page().__AGENTMART_SPEAK__===true:'speechSynthesis' in window;
}
// Browsers load their voices a moment after the page. One with no voices at all never says so, hence the time limit.
function voiceList(){
  return new Promise<SpeechSynthesisVoice[]>(resolve=>{
    const synth=window.speechSynthesis,now=synth.getVoices();if(now.length)return resolve(now);
    const ready=()=>{clearTimeout(timer);synth.removeEventListener('voiceschanged',ready);resolve(synth.getVoices())};
    const timer=setTimeout(ready,2500);synth.addEventListener('voiceschanged',ready);
  });
}
// Reads the whole message. onEnd is called once when it finishes or cannot be read; it is not called after cancel().
export function startSpeaking(text:string,onEnd:(error?:SpeakError)=>void):SpeakSession{
  return page().ReactNativeWebView?speakInApp(text,onEnd):speakInBrowser(text,onEnd);
}
function speakInApp(text:string,onEnd:(error?:SpeakError)=>void):SpeakSession{
  const app=page().ReactNativeWebView!,id=nextSession++;
  const close=()=>window.removeEventListener('agentmart:speak',receive);
  function receive(event:Event){const detail=(event as CustomEvent<{id:number;error?:SpeakError}>).detail;if(detail?.id!==id)return;close();onEnd(detail.error)}
  window.addEventListener('agentmart:speak',receive);
  app.postMessage(`agentmart:speak:start:${id}:${text.slice(0,4000)}`);
  return{cancel(){close();app.postMessage(`agentmart:speak:cancel:${id}`)}};
}
function speakInBrowser(text:string,onEnd:(error?:SpeakError)=>void):SpeakSession{
  const synth=window.speechSynthesis,lang=spokenLang(text),parts=spokenParts(text);let done=false;
  const finish=(error?:SpeakError)=>{if(done)return;done=true;onEnd(error)};
  synth.cancel();
  void voiceList().then(voices=>{
    if(done)return;
    const code=(v:SpeechSynthesisVoice)=>v.lang.toLowerCase().replace('_','-'),matching=voices.filter(v=>code(v).split('-')[0]===lang);
    if(!matching.length)return finish('no-voice');
    const voice=matching.find(v=>code(v)===locales[lang].toLowerCase())??matching[0];
    const next=(index:number)=>{
      if(done)return;if(index>=parts.length)return finish();
      const part=new SpeechSynthesisUtterance(parts[index]);part.voice=voice;part.lang=voice.lang;
      part.onend=()=>next(index+1);part.onerror=()=>finish('failed');synth.speak(part);
    };
    next(0);
  }).catch(()=>finish('failed'));
  return{cancel(){if(done)return;done=true;synth.cancel()}};
}
