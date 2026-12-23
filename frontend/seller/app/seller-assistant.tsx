'use client';
// Airaa, the iSmart Realty assistant, uses server-side rules through /api/buyer/chat, with an optional AI backup on the server for messages
// the rules do not understand.
import {useEffect,useRef,useState} from 'react';
import {AlertTriangle,ArrowLeft,Bot,Building2,CheckCircle2,FileText,IndianRupee,Info,Megaphone,Mic,Send,ShieldCheck,Square,Trash2,TrendingUp,Volume2} from 'lucide-react';
import {chatAction} from '../../shared/chat-intent';
import {chatWord,sellerAreaRate,sellerRiskCheck,type CheckPoint} from './seller-chat-actions';
import {useBackLayer} from '../lib/back-stack';
import {useSellerLanguage} from '../lib/seller-preferences';
import {startVoice,voiceAvailable,type VoiceError,type VoiceSession} from '../lib/voice-input';
import {speakAvailable,startSpeaking,type SpeakSession} from '../lib/speak';
import {spokenLang} from '../../shared/spoken-text';

type BotListing={id:string;title:string;type:string;purpose:string;price:number;area:number;unit:string;city:string;locality:string;bedrooms?:number;photo?:string};
type BotStats={count:number;avg:number;min:number;max:number;rate?:number;unit?:string};
type BotAnswer={reply:string;listings:BotListing[];total:number;suggestions:string[];query?:Record<string,unknown>;stats?:BotStats;ai?:boolean};
type Message={id:number;from:'user'|'bot';text:string;ai?:boolean;listings?:BotListing[];stats?:BotStats;checks?:CheckPoint[]};
// Labels for the price summary, the card buttons and Clear chat. The follow-ups are questions chatAction() understands.
const extra:Record<'en'|'te'|'hi',{risk:string;rate:string;askRisk:string;askRate:string;match:string;matches:string;average:string;range:string;per:string;clear:string;confirm:string}>={
  en:{risk:'Check risks',rate:'Area rate',askRisk:'Is this property safe?',askRate:'What is the rate here?',match:'match',matches:'matches',average:'average',range:'range',per:'per {unit}',clear:'Clear chat',confirm:'Clear?'},
  te:{risk:'ప్రమాదాలు చూడండి',rate:'ప్రాంత ధర',askRisk:'ఈ ఆస్తి సురక్షితమేనా?',askRate:'ఇక్కడ ధర ఎంత?',match:'ఫలితం',matches:'ఫలితాలు',average:'సగటు',range:'పరిధి',per:'ఒక్కో {unit}కు',clear:'చాట్ తొలగించండి',confirm:'తొలగించాలా?'},
  hi:{risk:'जोखिम जाँचें',rate:'इलाके की दर',askRisk:'क्या यह प्रॉपर्टी सुरक्षित है?',askRate:'यहाँ की दर क्या है?',match:'नतीजा',matches:'नतीजे',average:'औसत',range:'दायरा',per:'प्रति {unit}',clear:'चैट मिटाएँ',confirm:'मिटाएँ?'},
};
const checkIcon={ok:CheckCircle2,warn:AlertTriangle,info:Info};

// The widget's own text in the seller's language (Settings → Language). The server answers in the same language.
// Machine-assisted translation: have a native speaker review it before release.
type Lang='en'|'te'|'hi';
const starterIcons=[Building2,Megaphone,IndianRupee,FileText];
const ui:Record<Lang,{welcome:string;tryAsking:string;starters:string[];title:string;subtitle:string;open:string;close:string;placeholder:string;message:string;send:string;typing:string;offline:string;unavailable:string;month:string;back:string;money:[string,string];openListing:string;other:string;openBuyer:string;aiNote:string;speaker:{read:string;stop:string;noVoice:string;failed:string};voice:{speak:string;stop:string;listening:string;language:string;errors:Record<VoiceError,string>}}>={
  en:{welcome:"Hi! I'm Airaa, your iSmart Realty assistant. Ask me how to do something in Seller Studio, or compare prices, like \"average price of plots in Guntur\".",starters:['How do I add a property?','How do I publish a listing?','Average price of plots','How do I share documents with a buyer?'],tryAsking:'Try asking',title:'Airaa',subtitle:'Help with Seller Studio and prices',open:'Open Airaa',close:'Close Airaa',placeholder:'Ask a question',message:'Message to Airaa',send:'Send message',typing:'Airaa is typing',offline:'Cannot reach the server. Please try again.',unavailable:'Airaa is unavailable right now.',month:'/mo',back:'Back',money:['Cr','L'],openListing:'Open in Properties',other:"Another seller's listing",openBuyer:'Open the buyer property page',aiNote:'AI answer. It can be wrong, so check important details.',speaker:{read:'Read aloud',stop:'Stop reading',noVoice:'This device has no {language} voice.',failed:'This message could not be read aloud.'},voice:{speak:'Ask by voice',stop:'Stop listening',listening:'Listening…',language:'Voice language',errors:{permission:'Allow microphone access in your settings to ask by voice.','no-speech':"I didn't hear anything. Please try again.",network:'Voice typing needs an internet connection.',language:'This device cannot recognise speech in this language.',failed:'Voice typing is not working right now. Please type your question.'}}},
  te:{welcome:'నమస్కారం! నేను Airaa, మీ iSmart Realty అసిస్టెంట్‌ని. Seller Studioలో ఏదైనా ఎలా చేయాలో అడగండి, లేదా ధరలు పోల్చమనండి, ఉదాహరణకు "గుంటూరులో ప్లాట్ల సగటు ధర".',starters:['ఆస్తిని ఎలా జోడించాలి?','లిస్టింగ్‌ను ఎలా ప్రచురించాలి?','ప్లాట్ల సగటు ధర','కొనుగోలుదారుతో పత్రాలు ఎలా పంచుకోవాలి?'],tryAsking:'ఇలా అడిగి చూడండి',title:'Airaa',subtitle:'Seller Studio, ధరల గురించి సహాయం',open:'Airaaను తెరవండి',close:'Airaaను మూసివేయండి',placeholder:'ప్రశ్న అడగండి',message:'Airaaకు సందేశం',send:'సందేశం పంపండి',typing:'Airaa టైప్ చేస్తోంది',offline:'సర్వర్‌ను చేరుకోలేకపోయాం. మళ్లీ ప్రయత్నించండి.',unavailable:'Airaa ప్రస్తుతం అందుబాటులో లేదు.',month:'/నెల',back:'వెనుకకు',money:['కోట్లు','లక్షలు'],openListing:'ప్రాపర్టీలలో తెరవండి',other:'మరో అమ్మకందారు లిస్టింగ్',openBuyer:'కొనుగోలుదారు ఆస్తి పేజీని తెరవండి',aiNote:'AI సమాధానం. తప్పు ఉండవచ్చు, ముఖ్యమైన వివరాలు సరిచూసుకోండి.',speaker:{read:'చదివి వినిపించండి',stop:'చదవడం ఆపండి',noVoice:'ఈ పరికరంలో {language} వాయిస్ లేదు.',failed:'ఈ సందేశాన్ని చదివి వినిపించలేకపోయాం.'},voice:{speak:'మాట్లాడి అడగండి',stop:'వినడం ఆపండి',listening:'వింటున్నాను…',language:'మాట్లాడే భాష',errors:{permission:'మాట్లాడి అడగడానికి సెట్టింగ్‌లలో మైక్రోఫోన్ అనుమతి ఇవ్వండి.','no-speech':'ఏమీ వినిపించలేదు. మళ్లీ ప్రయత్నించండి.',network:'వాయిస్ టైపింగ్‌కు ఇంటర్నెట్ కనెక్షన్ అవసరం.',language:'ఈ పరికరం ఈ భాషలో మాటలను గుర్తించలేదు.',failed:'వాయిస్ టైపింగ్ ప్రస్తుతం పనిచేయడం లేదు. దయచేసి మీ ప్రశ్నను టైప్ చేయండి.'}}},
  hi:{welcome:'नमस्ते! मैं Airaa हूँ, आपका iSmart Realty असिस्टेंट। मुझसे पूछिए कि Seller Studio में कोई काम कैसे करें, या कीमतों की तुलना करवाइए, जैसे "गुंटूर में प्लॉट की औसत कीमत"।',starters:['प्रॉपर्टी कैसे जोड़ें?','लिस्टिंग कैसे प्रकाशित करें?','प्लॉट की औसत कीमत','खरीदार के साथ दस्तावेज़ कैसे साझा करें?'],tryAsking:'यह पूछकर देखें',title:'Airaa',subtitle:'Seller Studio और कीमतों में मदद',open:'Airaa खोलें',close:'Airaa बंद करें',placeholder:'सवाल पूछें',message:'Airaa को संदेश',send:'संदेश भेजें',typing:'Airaa लिख रहा है',offline:'सर्वर से संपर्क नहीं हो पाया। फिर से कोशिश करें।',unavailable:'Airaa अभी उपलब्ध नहीं है।',month:'/माह',back:'वापस',money:['करोड़','लाख'],openListing:'प्रॉपर्टी में खोलें',other:'दूसरे विक्रेता की लिस्टिंग',openBuyer:'खरीदार प्रॉपर्टी पेज खोलें',aiNote:'AI का जवाब। यह ग़लत हो सकता है, ज़रूरी जानकारी जाँच लें।',speaker:{read:'पढ़कर सुनाएँ',stop:'पढ़ना बंद करें',noVoice:'इस डिवाइस में {language} आवाज़ नहीं है।',failed:'यह संदेश पढ़कर नहीं सुनाया जा सका।'},voice:{speak:'बोलकर पूछें',stop:'सुनना बंद करें',listening:'सुन रहा हूँ…',language:'बोलने की भाषा',errors:{permission:'बोलकर पूछने के लिए सेटिंग में माइक्रोफ़ोन की अनुमति दें।','no-speech':'कुछ सुनाई नहीं दिया। फिर से कोशिश करें।',network:'वॉइस टाइपिंग के लिए इंटरनेट कनेक्शन ज़रूरी है।',language:'यह डिवाइस इस भाषा में बोली नहीं पहचान सकता।',failed:'वॉइस टाइपिंग अभी काम नहीं कर रही है। कृपया अपना सवाल टाइप करें।'}}},
};
// The mic listens in the seller's language until another one is picked with the small button beside it.
const voiceLangs:{value:Lang;short:string;name:string}[]=[{value:'en',short:'EN',name:'English'},{value:'te',short:'తె',name:'తెలుగు'},{value:'hi',short:'हि',name:'हिन्दी'}];
// Another seller's listing opens on the buyer property page. Inside the iSmart Realty app (phone WebView or web iframe) the
// app is asked to open it, as sign-out does; opened directly in a browser, the buyer web app is used if
// NEXT_PUBLIC_BUYER_APP_URL is set. Returns false when there is nowhere to open it.
const buyerAppUrl=process.env.NEXT_PUBLIC_BUYER_APP_URL;
function canOpenBuyerPage(){return typeof window!=='undefined'&&(!!(window as {ReactNativeWebView?:unknown}).ReactNativeWebView||window.parent!==window||!!buyerAppUrl)}
function openBuyerPage(id:string){
  const message='agentmart:open-property:'+id,native=(window as {ReactNativeWebView?:{postMessage:(m:string)=>void}}).ReactNativeWebView;
  if(native)native.postMessage(message);
  else if(window.parent!==window)window.parent.postMessage(message,'*');
  else if(buyerAppUrl)window.open(new URL('/property/'+encodeURIComponent(id),buyerAppUrl).toString(),'_blank','noopener');
}
const money=(v:number,l:Lang)=>v>=1e7?`₹${+(v/1e7).toFixed(2)} ${ui[l].money[0]}`:v>=1e5?`₹${+(v/1e5).toFixed(2)} ${ui[l].money[1]}`:`₹${Math.round(v).toLocaleString('en-IN')}`;

// The round chatbot button. A click opens the chat; dragging moves it anywhere on the screen, and it stays there next time.
// The CSS keeps it on the screen (and above the phone menu) when the window changes size.
const spotKey='agentmart-chat-button-v1';
function ChatButton({label,onOpen}:{label:string;onOpen:()=>void}){
  const [spot,setSpot]=useState<{right:number;bottom:number}|null>(null),[dragging,setDragging]=useState(false);
  const drag=useRef<{x:number;y:number;right:number;bottom:number}|null>(null),moved=useRef(false),button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(spotKey)||'null');if(Number.isFinite(saved?.right)&&Number.isFinite(saved?.bottom))setSpot({right:saved.right,bottom:saved.bottom})}catch{/* Keep the usual place. */}},[]);
  const place=()=>{const box=button.current!.getBoundingClientRect();return{right:Math.round(document.documentElement.clientWidth-box.right),bottom:Math.round(window.innerHeight-box.bottom)}};
  function finish(){if(drag.current&&moved.current){const at=place();setSpot(at);try{localStorage.setItem(spotKey,JSON.stringify(at))}catch{/* Storage is off: it stays until the page is reloaded. */}}drag.current=null;setDragging(false)}
  return <button ref={button} type="button" className={'sa-fab'+(dragging?' dragging':'')} aria-label={label} style={spot?{['--sa-right' as string]:spot.right+'px',['--sa-bottom' as string]:spot.bottom+'px'}:undefined}
    onPointerDown={e=>{if(e.button)return;moved.current=false;drag.current={x:e.clientX,y:e.clientY,...place()};e.currentTarget.setPointerCapture(e.pointerId)}}
    onPointerMove={e=>{const from=drag.current;if(!from)return;const dx=e.clientX-from.x,dy=e.clientY-from.y;if(!moved.current&&Math.abs(dx)+Math.abs(dy)<=8)return;moved.current=true;setDragging(true);setSpot({right:from.right-dx,bottom:from.bottom-dy})}}
    onPointerUp={finish} onPointerCancel={finish}
    onClick={()=>{if(moved.current)moved.current=false;else onOpen()}}><svg className="sa-robot" width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true"><line x1="12" y1="2.5" x2="12" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="12" cy="2.5" r="1.6" className="sa-robot-accent"/><rect x="4" y="6.5" width="16" height="12.5" rx="4" stroke="currentColor" strokeWidth="1.8"/><rect x="1.3" y="11" width="2" height="4" rx="1" className="sa-robot-accent"/><rect x="20.7" y="11" width="2" height="4" rx="1" className="sa-robot-accent"/><circle cx="9" cy="12.5" r="1.7" className="sa-robot-accent"/><circle cx="15" cy="12.5" r="1.7" className="sa-robot-accent"/><line x1="9.5" y1="16.2" x2="14.5" y2="16.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg><span className="sa-fab-name">Airaa</span></button>;
}

// isOwn tells whether a listing is in this seller's workspace; onOpenProperty opens it in Properties.
export default function SellerAssistant({isOwn,onOpenProperty,userId}:{isOwn?:(id:string)=>boolean;onOpenProperty?:(id:string)=>void;userId?:string}={}){
  const [language]=useSellerLanguage(),lang:Lang=language==='te'||language==='hi'?language:'en',copy=ui[lang],more=extra[lang];
  // The welcome (id 0) and the starter chips follow the current language until the server sends its own suggestions.
  const [open,setOpen]=useState(false),[messages,setMessages]=useState<Message[]>([{id:0,from:'bot',text:''}]),[suggestions,setSuggestions]=useState<string[]|null>(null),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false);
  const context=useRef<Record<string,unknown>|undefined>(undefined),nextId=useRef(1),list=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),voice=useRef<VoiceSession|null>(null);
  // The message being read aloud, and a note when it cannot be.
  const speaker=useRef<SpeakSession|null>(null),[speakingId,setSpeakingId]=useState<number|null>(null),[speakNote,setSpeakNote]=useState('');
  const [listening,setListening]=useState(false),[voiceNote,setVoiceNote]=useState<VoiceError|null>(null),[pickedLang,setPickedLang]=useState<Lang|null>(null),voiceLang=voiceLangs.find(x=>x.value===(pickedLang??lang))!;
  // The assistant fills the screen: the back arrow, and the phone's back button inside the app, close it.
  useBackLayer(open,()=>setOpen(false));
  // The property that "this" means: the first card of the latest answer, or the last one asked about.
  const focus=useRef<{id:string;price:number;area:number;unit:string;city:string;title:string}|undefined>(undefined);
  // The conversation is kept in this browser for each seller account, so it is still there after a reload. Only the latest messages are kept.
  const historyKey='agentmart-seller-aira-v1:'+(userId||'guest');
  const [restored,setRestored]=useState<string|null>(null),[confirmClear,setConfirmClear]=useState(false);
  useEffect(()=>{
    let list:Message[]=[],saved:{messages?:unknown;context?:Record<string,unknown>;focus?:NonNullable<typeof focus.current>;suggestions?:unknown}|null=null;
    try{saved=JSON.parse(localStorage.getItem(historyKey)||'null');list=Array.isArray(saved?.messages)?saved.messages.filter((m:Message)=>m&&Number.isInteger(m.id)&&(m.from==='user'||m.from==='bot')&&typeof m.text==='string'):[]}catch{/* Storage is off or the saved chat is damaged: start fresh. */}
    // Loading this account's saved chat from browser storage, once per account.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessages(list.length?list:[{id:0,from:'bot',text:''}]);
    nextId.current=list.length?Math.max(...list.map(m=>m.id))+1:1;
    context.current=list.length&&saved?.context&&typeof saved.context==='object'?saved.context:undefined;
    focus.current=list.length&&saved?.focus&&typeof saved.focus.id==='string'?saved.focus:undefined;
    setSuggestions(list.length&&Array.isArray(saved?.suggestions)?saved.suggestions.filter((x:unknown)=>typeof x==='string').slice(0,6):null);
    setRestored(historyKey);
  },[historyKey]);
  useEffect(()=>{if(restored!==historyKey)return;try{localStorage.setItem(historyKey,JSON.stringify({messages:messages.slice(-100),context:context.current,focus:focus.current,suggestions}))}catch{/* Storage is full or off: the chat still works. */}},[messages,suggestions,restored,historyKey]);
  useEffect(()=>{if(!confirmClear)return;const timer=setTimeout(()=>setConfirmClear(false),4000);return()=>clearTimeout(timer)},[confirmClear]);
  function clearChat(){
    if(!confirmClear){setConfirmClear(true);return}
    // The conversation is saved on the server as deleted, and it is removed from this browser either way.
    fetch('/api/buyer/chat/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({role:'seller',messages:messages.map(m=>({from:m.from,text:m.text}))})}).catch(()=>{});
    setConfirmClear(false);stopSpeaking();voice.current?.cancel();voice.current=null;setListening(false);
    setMessages([{id:0,from:'bot',text:''}]);setSuggestions(null);nextId.current=1;context.current=undefined;focus.current=undefined;
  }
  // A button under a card, or a follow-up such as "is this safe?". The question is shown as the seller's message first.
  async function runAction(action:'risk'|'rates',p:NonNullable<typeof focus.current>,asked?:string){
    if(busy)return;
    if(asked)setMessages(m=>[...m,{id:nextId.current++,from:'user',text:asked}]);
    focus.current=p;stopSpeaking();setBusy(true);
    setSuggestions([action==='risk'?more.askRate:more.askRisk]);
    try{
      if(action==='risk'){const checks=await sellerRiskCheck(p.id,voiceLang.value);setMessages(m=>[...m,{id:nextId.current++,from:'bot',text:chatWord(lang,'intro',{title:p.title}),checks}])}
      else{const text=await sellerAreaRate(p,voiceLang.value);setMessages(m=>[...m,{id:nextId.current++,from:'bot',text}])}
    }finally{setBusy(false);input.current?.focus()}
  }
  useEffect(()=>{if(open)list.current?.scrollTo({top:list.current.scrollHeight,behavior:'smooth'})},[messages,open]);
  // On phones the keyboard shrinks the visible screen and the browser scrolls the page to show the field, which pushed the fixed panel (and its header) around.
  // Lock the page and fit the panel to the visible area so the header stays put.
  useEffect(()=>{if(!open)return;const vv=window.visualViewport,root=document.documentElement;root.classList.add('sa-lock');const inApp=!!(window as any).ReactNativeWebView||window.parent!==window;if(inApp)root.classList.add('sa-inapp');const fit=()=>{root.style.setProperty('--sa-h',(vv?vv.height:window.innerHeight)+'px');root.style.setProperty('--sa-top',(vv?vv.offsetTop:0)+'px');if(window.scrollY)window.scrollTo(0,0)};fit();vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);window.addEventListener('scroll',fit);return()=>{vv?.removeEventListener('resize',fit);vv?.removeEventListener('scroll',fit);window.removeEventListener('scroll',fit);root.classList.remove('sa-lock','sa-inapp');root.style.removeProperty('--sa-h');root.style.removeProperty('--sa-top')}},[open]);
  useEffect(()=>{if(!open)return;input.current?.focus();const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('keydown',esc);return()=>document.removeEventListener('keydown',esc)},[open]);
  // Closing the assistant turns the microphone and the voice off.
  useEffect(()=>{if(!open)return;return()=>{speaker.current?.cancel();speaker.current=null;setSpeakingId(null);setSpeakNote('');voice.current?.cancel();voice.current=null;setListening(false);setVoiceNote(null)}},[open]);
  function stopSpeaking(){speaker.current?.cancel();speaker.current=null;setSpeakingId(null);setSpeakNote('')}
  function toggleSpeaker(id:number,text:string){
    const playing=speakingId===id;stopSpeaking();voice.current?.cancel();voice.current=null;setListening(false);setVoiceNote(null);
    if(playing)return;
    setSpeakingId(id);
    speaker.current=startSpeaking(text,error=>{speaker.current=null;setSpeakingId(null);if(error)setSpeakNote(error==='no-voice'?copy.speaker.noVoice.replace('{language}',voiceLangs.find(x=>x.value===spokenLang(text))!.name):copy.speaker.failed)});
  }
  // The words appear in the typing box so they can be checked and corrected before sending.
  function toggleVoice(){
    if(listening){voice.current?.stop();return}
    stopSpeaking();const before=draft.trim();setVoiceNote(null);setListening(true);
    voice.current=startVoice(voiceLang.value,{onText:text=>setDraft(((before?before+' ':'')+text).slice(0,500)),onEnd:error=>{voice.current=null;setListening(false);setVoiceNote(error??null)}});
  }
  async function send(text:string){
    const message=text.trim().slice(0,500);if(!message||busy)return;
    stopSpeaking();
    voice.current?.cancel();voice.current=null;setListening(false);setVoiceNote(null);
    setDraft('');setMessages(m=>[...m,{id:nextId.current++,from:'user',text:message}]);
    const action=focus.current?chatAction(message):undefined;
    if(action==='risk'||action==='rates')return runAction(action,focus.current!);
    setBusy(true);input.current?.focus();
    // The last few messages let the AI backup follow the conversation. The welcome is left out.
    const history=messages.filter(m=>m.id).slice(-6).map(m=>({from:m.from,text:m.text}));
    try{
      const r=await fetch('/api/buyer/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message,role:'seller',lang:voiceLang.value,context:context.current,history})});
      const answer=await r.json() as BotAnswer&{error?:string};
      if(!r.ok)throw Error(answer.error||copy.unavailable);
      context.current=answer.query;
      const first=answer.listings?.[0];if(first)focus.current={id:first.id,price:first.price,area:first.area,unit:first.unit,city:first.city,title:first.title};
      setMessages(m=>[...m,{id:nextId.current++,from:'bot',text:answer.reply,ai:answer.ai,listings:answer.listings,stats:answer.listings?.length?answer.stats:undefined}]);
      setSuggestions(answer.suggestions?.length?answer.suggestions:null);
    }catch(e){const text=e instanceof Error&&!/json|fetch/i.test(e.message)?e.message:copy.offline;setMessages(m=>[...m,{id:nextId.current++,from:'bot',text}])}
    finally{setBusy(false);input.current?.focus()}
  }
  // Before the first question the suggestions fill the empty page as large buttons; afterwards they are small ones above the typing box.
  const fresh=messages.length===1&&!busy;
  return <>
    {!open&&<ChatButton label={copy.open} onOpen={()=>setOpen(true)}/>}
    {open&&<section className="sa-panel" aria-label={copy.title}>
      <header className="sa-head"><button type="button" className="sa-back" aria-label={copy.back} onClick={()=>setOpen(false)}><ArrowLeft size={22}/></button><span className="sa-avatar" aria-hidden="true"><Bot size={28}/></span><div><strong>{copy.title}</strong><small>iSmart Realty assistant</small></div>{messages.length>1&&<button type="button" className={'sa-clear'+(confirmClear?' on':'')} disabled={busy} aria-label={confirmClear?more.confirm:more.clear} title={more.clear} onClick={clearChat}>{confirmClear?more.confirm:<Trash2 size={20}/>}</button>}<button type="button" className="sa-voice-lang" disabled={listening} aria-label={`${copy.voice.language}: ${voiceLang.name}`} title={voiceLang.name} onClick={()=>{setVoiceNote(null);setPickedLang(voiceLangs[(voiceLangs.indexOf(voiceLang)+1)%voiceLangs.length].value)}}>{voiceLang.short}</button></header>
      <div className="sa-messages" ref={list} aria-live="polite">
        {messages.map(m=><div key={m.id} className={'sa-row '+m.from}>
          <div className="sa-line">{m.from==='bot'&&<span className="sa-bot" aria-hidden="true"><Bot size={20}/></span>}<p className={'sa-bubble '+m.from}>{m.id===0?copy.welcome:m.text}</p>{m.from==='bot'&&speakAvailable()&&<button type="button" className={'sa-speaker'+(speakingId===m.id?' on':'')} aria-pressed={speakingId===m.id} aria-label={speakingId===m.id?copy.speaker.stop:copy.speaker.read} title={speakingId===m.id?copy.speaker.stop:copy.speaker.read} onClick={()=>toggleSpeaker(m.id,m.id===0?copy.welcome:m.text)}>{speakingId===m.id?<Square size={14} fill="currentColor"/>:<Volume2 size={18}/>}</button>}</div>
          {m.ai&&<small className="sa-ai-note">{copy.aiNote}</small>}
          {!!m.checks?.length&&<ul className="sa-report">{m.checks.map((c,i)=>{const Icon=checkIcon[c.level];return <li key={i} className={c.level}><Icon size={18} aria-hidden="true"/><span>{c.text}</span></li>})}</ul>}
          {m.stats&&<div className="sa-stats" role="group" aria-label={more.average}>
            <span><b>{m.stats.count}</b><small>{m.stats.count===1?more.match:more.matches}</small></span>
            <span><b>{money(m.stats.avg,lang)}</b><small>{more.average}</small></span>
            {m.stats.count>1&&<span><b>{money(m.stats.min,lang)} – {money(m.stats.max,lang)}</b><small>{more.range}</small></span>}
            {!!m.stats.rate&&<span><b>{money(m.stats.rate,lang)}</b><small>{more.per.replace('{unit}',m.stats.unit||'')}</small></span>}
          </div>}
          {m.listings?.map(p=>{
            // A listing in this workspace opens its details in Properties; another seller's listing opens the buyer property page.
            const own=!!onOpenProperty&&!!isOwn?.(p.id),other=!own&&canOpenBuyerPage(),label=own?copy.openListing:copy.openBuyer;
            const body=<>{p.photo?<img src={p.photo} alt=""/>:<span className="sa-nophoto"/>}<span className="sa-card-copy"><b>{p.title}</b><small>{[p.bedrooms?p.bedrooms+' BHK':'',p.type,p.area+' '+p.unit].filter(Boolean).join(' · ')}</small><small>{[p.locality,p.city].filter(Boolean).join(', ')}</small>{!own&&<small className="sa-other">{copy.other}</small>}</span><strong>{money(p.price,lang)}{p.purpose==='Rent'?copy.month:''}</strong></>;
            const card=own||other?<button type="button" className="sa-card sa-card-link" title={label} aria-label={`${p.title}. ${label}`} onClick={()=>{if(own)onOpenProperty!(p.id);else openBuyerPage(p.id)}}>{body}</button>:<div className="sa-card">{body}</div>;
            const spot={id:p.id,price:p.price,area:p.area,unit:p.unit,city:p.city,title:p.title};
            return <div key={p.id} className="sa-card-wrap">{card}<div className="sa-actions">
              <button type="button" disabled={busy} aria-label={`${more.risk}: ${p.title}`} onClick={()=>void runAction('risk',spot,`${more.askRisk} (${p.title})`)}><ShieldCheck size={16}/>{more.risk}</button>
              <button type="button" disabled={busy} aria-label={`${more.rate}: ${p.title}`} onClick={()=>void runAction('rates',spot,`${more.askRate} (${p.title})`)}><TrendingUp size={16}/>{more.rate}</button>
            </div></div>})}
        </div>)}
        {busy&&<div className="sa-line"><span className="sa-bot" aria-hidden="true"><Bot size={20}/></span><p className="sa-bubble bot sa-typing" aria-label={copy.typing}><span/><span/><span/></p></div>}
      </div>
      {fresh&&<div className="sa-try sa-try-dock"><strong>{copy.tryAsking}</strong><div>{(suggestions||copy.starters).map((x,i)=>{const Icon=starterIcons[i%starterIcons.length];return <button type="button" key={x} onClick={()=>void send(x)}><span aria-hidden="true"><Icon size={15}/></span>{x}</button>})}</div></div>}
      {!fresh&&<div className="sa-chips">{(suggestions||copy.starters).map(x=><button type="button" key={x} disabled={busy} onClick={()=>void send(x)}>{x}</button>)}</div>}
      {voiceNote&&<p className="sa-voice-note" role="alert">{copy.voice.errors[voiceNote]}</p>}
      {speakNote&&<p className="sa-voice-note" role="alert">{speakNote}</p>}
      <form className="sa-input" onSubmit={e=>{e.preventDefault();void send(draft)}}><input ref={input} value={draft} maxLength={500} onChange={e=>setDraft(e.target.value)} readOnly={listening} placeholder={listening?copy.voice.listening:copy.placeholder} aria-label={copy.message}/>{voiceAvailable()&&<><button type="button" className={'sa-mic'+(listening?' on':'')} disabled={busy} aria-pressed={listening} aria-label={listening?copy.voice.stop:copy.voice.speak} onClick={toggleVoice}>{listening?<Square size={17} fill="currentColor"/>:<Mic size={20}/>}</button></>}<button type="submit" disabled={!draft.trim()||busy} aria-label={copy.send} onMouseDown={e=>e.preventDefault()}><Send size={19}/></button></form>
    </section>}
  </>;
}
