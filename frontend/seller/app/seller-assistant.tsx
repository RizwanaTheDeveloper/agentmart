'use client';
// iSmart Realty Assistant uses server-side rules through /api/buyer/chat. No AI model or API key.
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,MessageCircle,Send} from 'lucide-react';
import {useBackLayer} from '../lib/back-stack';
import {useSellerLanguage} from '../lib/seller-preferences';

type BotListing={id:string;title:string;type:string;purpose:string;price:number;area:number;unit:string;city:string;locality:string;bedrooms?:number;photo?:string};
type BotAnswer={reply:string;listings:BotListing[];total:number;suggestions:string[];query?:Record<string,unknown>};
type Message={id:number;from:'user'|'bot';text:string;listings?:BotListing[]};

// The widget's own text in the seller's language (Settings → Language). The server answers in the same language.
// Machine-assisted translation: have a native speaker review it before release.
type Lang='en'|'te'|'hi';
const ui:Record<Lang,{welcome:string;starters:string[];title:string;subtitle:string;open:string;close:string;placeholder:string;message:string;send:string;typing:string;offline:string;unavailable:string;month:string;back:string;money:[string,string];openListing:string;other:string;openBuyer:string}>={
  en:{welcome:"Hi! I'm the iSmart Realty Assistant. Ask me how to do something in Seller Studio, or compare prices, like \"average price of plots in Guntur\".",starters:['How do I add a property?','How do I publish a listing?','Average price of plots','How do I share documents with a buyer?'],title:'iSmart Realty Assistant',subtitle:'Help with Seller Studio and prices',open:'Open iSmart Realty Assistant',close:'Close assistant',placeholder:'Ask a question',message:'Message to the assistant',send:'Send message',typing:'Assistant is typing',offline:'Cannot reach the server. Please try again.',unavailable:'The assistant is unavailable right now.',month:'/mo',back:'Back',money:['Cr','L'],openListing:'Open in Properties',other:"Another seller's listing",openBuyer:'Open the buyer property page'},
  te:{welcome:'నమస్కారం! నేను iSmart Realty అసిస్టెంట్‌ని. Seller Studioలో ఏదైనా ఎలా చేయాలో అడగండి, లేదా ధరలు పోల్చమనండి, ఉదాహరణకు "గుంటూరులో ప్లాట్ల సగటు ధర".',starters:['ఆస్తిని ఎలా జోడించాలి?','లిస్టింగ్‌ను ఎలా ప్రచురించాలి?','ప్లాట్ల సగటు ధర','కొనుగోలుదారుతో పత్రాలు ఎలా పంచుకోవాలి?'],title:'iSmart Realty అసిస్టెంట్',subtitle:'Seller Studio, ధరల గురించి సహాయం',open:'iSmart Realty అసిస్టెంట్‌ను తెరవండి',close:'అసిస్టెంట్‌ను మూసివేయండి',placeholder:'ప్రశ్న అడగండి',message:'అసిస్టెంట్‌కు సందేశం',send:'సందేశం పంపండి',typing:'అసిస్టెంట్ టైప్ చేస్తోంది',offline:'సర్వర్‌ను చేరుకోలేకపోయాం. మళ్లీ ప్రయత్నించండి.',unavailable:'అసిస్టెంట్ ప్రస్తుతం అందుబాటులో లేదు.',month:'/నెల',back:'వెనుకకు',money:['కోట్లు','లక్షలు'],openListing:'ప్రాపర్టీలలో తెరవండి',other:'మరో అమ్మకందారు లిస్టింగ్',openBuyer:'కొనుగోలుదారు ఆస్తి పేజీని తెరవండి'},
  hi:{welcome:'नमस्ते! मैं iSmart Realty असिस्टेंट हूँ। मुझसे पूछिए कि Seller Studio में कोई काम कैसे करें, या कीमतों की तुलना करवाइए, जैसे "गुंटूर में प्लॉट की औसत कीमत"।',starters:['प्रॉपर्टी कैसे जोड़ें?','लिस्टिंग कैसे प्रकाशित करें?','प्लॉट की औसत कीमत','खरीदार के साथ दस्तावेज़ कैसे साझा करें?'],title:'iSmart Realty असिस्टेंट',subtitle:'Seller Studio और कीमतों में मदद',open:'iSmart Realty असिस्टेंट खोलें',close:'असिस्टेंट बंद करें',placeholder:'सवाल पूछें',message:'असिस्टेंट को संदेश',send:'संदेश भेजें',typing:'असिस्टेंट लिख रहा है',offline:'सर्वर से संपर्क नहीं हो पाया। फिर से कोशिश करें।',unavailable:'असिस्टेंट अभी उपलब्ध नहीं है।',month:'/माह',back:'वापस',money:['करोड़','लाख'],openListing:'प्रॉपर्टी में खोलें',other:'दूसरे विक्रेता की लिस्टिंग',openBuyer:'खरीदार प्रॉपर्टी पेज खोलें'},
};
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

// isOwn tells whether a listing is in this seller's workspace; onOpenProperty opens it in Properties.
export default function SellerAssistant({isOwn,onOpenProperty}:{isOwn?:(id:string)=>boolean;onOpenProperty?:(id:string)=>void}={}){
  const [language]=useSellerLanguage(),lang:Lang=language==='te'||language==='hi'?language:'en',copy=ui[lang];
  // The welcome (id 0) and the starter chips follow the current language until the server sends its own suggestions.
  const [open,setOpen]=useState(false),[messages,setMessages]=useState<Message[]>([{id:0,from:'bot',text:''}]),[suggestions,setSuggestions]=useState<string[]|null>(null),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false);
  const context=useRef<Record<string,unknown>|undefined>(undefined),nextId=useRef(1),list=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  // The assistant fills the screen: the back arrow, and the phone's back button inside the app, close it.
  useBackLayer(open,()=>setOpen(false));
  useEffect(()=>{if(open)list.current?.scrollTo({top:list.current.scrollHeight,behavior:'smooth'})},[messages,open]);
  // On phones the keyboard shrinks the visible screen and the browser scrolls the page to show the field, which pushed the fixed panel (and its header) around.
  // Lock the page and fit the panel to the visible area so the header stays put.
  useEffect(()=>{if(!open)return;const vv=window.visualViewport,root=document.documentElement;root.classList.add('sa-lock');const inApp=!!(window as any).ReactNativeWebView||window.parent!==window;if(inApp)root.classList.add('sa-inapp');const fit=()=>{root.style.setProperty('--sa-h',(vv?vv.height:window.innerHeight)+'px');root.style.setProperty('--sa-top',(vv?vv.offsetTop:0)+'px');if(window.scrollY)window.scrollTo(0,0)};fit();vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);window.addEventListener('scroll',fit);return()=>{vv?.removeEventListener('resize',fit);vv?.removeEventListener('scroll',fit);window.removeEventListener('scroll',fit);root.classList.remove('sa-lock','sa-inapp');root.style.removeProperty('--sa-h');root.style.removeProperty('--sa-top')}},[open]);
  useEffect(()=>{if(!open)return;input.current?.focus();const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('keydown',esc);return()=>document.removeEventListener('keydown',esc)},[open]);
  async function send(text:string){
    const message=text.trim().slice(0,500);if(!message||busy)return;
    setDraft('');setMessages(m=>[...m,{id:nextId.current++,from:'user',text:message}]);setBusy(true);input.current?.focus();
    try{
      const r=await fetch('/api/buyer/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message,role:'seller',lang,context:context.current})});
      const answer=await r.json() as BotAnswer&{error?:string};
      if(!r.ok)throw Error(answer.error||copy.unavailable);
      context.current=answer.query;
      setMessages(m=>[...m,{id:nextId.current++,from:'bot',text:answer.reply,listings:answer.listings}]);
      setSuggestions(answer.suggestions?.length?answer.suggestions:null);
    }catch(e){const text=e instanceof Error&&!/json|fetch/i.test(e.message)?e.message:copy.offline;setMessages(m=>[...m,{id:nextId.current++,from:'bot',text}])}
    finally{setBusy(false);input.current?.focus()}
  }
  return <>
    {!open&&<button type="button" className="sa-fab" aria-label={copy.open} onClick={()=>setOpen(true)}><MessageCircle size={26}/></button>}
    {open&&<section className="sa-panel" aria-label={copy.title}>
      <header className="sa-head"><button type="button" className="sa-back" aria-label={copy.back} onClick={()=>setOpen(false)}><ArrowLeft size={22}/></button><span className="sa-avatar"><img src="/app-icon.png" alt="iSmart Realty"/></span><div><strong>{copy.title}</strong><small>{copy.subtitle}</small></div></header>
      <div className="sa-messages" ref={list} aria-live="polite">
        {messages.map(m=><div key={m.id} className={'sa-row '+m.from}>
          <p className={'sa-bubble '+m.from}>{m.id===0?copy.welcome:m.text}</p>
          {m.listings?.map(p=>{
            // A listing in this workspace opens its details in Properties; another seller's listing opens the buyer property page.
            const own=!!onOpenProperty&&!!isOwn?.(p.id),other=!own&&canOpenBuyerPage(),label=own?copy.openListing:copy.openBuyer;
            const body=<>{p.photo?<img src={p.photo} alt=""/>:<span className="sa-nophoto"/>}<span className="sa-card-copy"><b>{p.title}</b><small>{[p.bedrooms?p.bedrooms+' BHK':'',p.type,p.area+' '+p.unit].filter(Boolean).join(' · ')}</small><small>{[p.locality,p.city].filter(Boolean).join(', ')}</small>{!own&&<small className="sa-other">{copy.other}</small>}</span><strong>{money(p.price,lang)}{p.purpose==='Rent'?copy.month:''}</strong></>;
            return own||other?<button type="button" key={p.id} className="sa-card sa-card-link" title={label} aria-label={`${p.title}. ${label}`} onClick={()=>{if(own)onOpenProperty!(p.id);else openBuyerPage(p.id)}}>{body}</button>:<div key={p.id} className="sa-card">{body}</div>})}
        </div>)}
        {busy&&<p className="sa-bubble bot sa-typing" aria-label={copy.typing}><span/><span/><span/></p>}
      </div>
      <div className="sa-chips">{(suggestions||copy.starters).map(x=><button type="button" key={x} disabled={busy} onClick={()=>void send(x)}>{x}</button>)}</div>
      <form className="sa-input" onSubmit={e=>{e.preventDefault();void send(draft)}}><input ref={input} value={draft} maxLength={500} onChange={e=>setDraft(e.target.value)} placeholder={copy.placeholder} aria-label={copy.message}/><button type="submit" disabled={!draft.trim()||busy} aria-label={copy.send} onMouseDown={e=>e.preventDefault()}><Send size={19}/></button></form>
    </section>}
  </>;
}
