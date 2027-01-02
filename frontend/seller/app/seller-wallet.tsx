'use client';
// The Seller wallet, the same design as the buyer app's Wallet (buyer/src/app/coins.tsx): keep the two alike. Its styles are the .sw-* rules in cute-pages.css.
// Sellers get 30 starting coins. Their coins are used by Airaa.
import {useEffect,useState} from 'react';
import {dateLocale} from '../lib/seller-preferences';
import {ArrowDown,ArrowUp,Gift,RefreshCw,Smartphone,Sparkles,Undo2,Wallet} from 'lucide-react';

type Entry={id:string;delta:number;reason:string;ref:string;created:string};
type Summary={balance:number;cost:number;freeReplies:number;starter:number;packs:Record<string,number>};
const reasons:Record<string,string>={starter:'Starting coins',airaa:'Airaa reply',refund:'Refund',manual:'Manual grant'};
// The icon in front of each kind of movement in the history.
const icons:Record<string,typeof Gift>={starter:Gift,manual:Gift,airaa:Sparkles,refund:Undo2};
const when=(iso:string)=>new Date(iso).toLocaleString(dateLocale(),{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});

// The iSmart coin: a polished gold coin with a bright face and an engraved "iS".
function CoinLogo({size}:{size:number}){
  const rim=Math.max(2,size*0.09);
  return <div style={{position:'relative',width:size,height:size,borderRadius:size/2,backgroundImage:'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)',display:'flex',alignItems:'center',justifyContent:'center',boxShadow:'0 8px 16px -6px rgba(185,119,0,0.9)',flexShrink:0}}>
    <div style={{width:size-rim*2,height:size-rim*2,borderRadius:size/2,backgroundImage:'linear-gradient(160deg, #FFF3A6 0%, #FFD23F 50%, #E8A000 100%)',border:'1px solid rgba(255,255,255,0.7)',display:'flex',alignItems:'center',justifyContent:'center'}}>
      <span style={{color:'#FFF9DC',fontSize:size*0.34,letterSpacing:-size*0.01,textShadow:`0 ${size*0.03}px 0 #A8640A`,lineHeight:1}}>iS</span>
    </div>
    <div style={{position:'absolute',top:size*0.12,left:size*0.22,width:size*0.2,height:size*0.1,borderRadius:size*0.05,background:'rgba(255,255,255,0.9)',transform:'rotate(-30deg)'}}/>
    <div style={{position:'absolute',bottom:size*0.14,right:size*0.16,width:size*0.08,height:size*0.08,borderRadius:size*0.04,background:'rgba(255,255,255,0.8)'}}/>
  </div>;
}

// Gold coins: one or two face-up coins on the left, and a stack of edge-on coins on the right.
function CoinPair({size,stacked=2,faces=1}:{size:number;stacked?:number;faces?:number}){
  const width=size*0.86,edge=size*0.3,gap=size*0.02,stackW=width+size*0.05;
  const step=stacked>2?edge*0.6:edge+gap,stackH=edge+step*(stacked-1),shift=size*0.2*(faces-1),stackLeft=size-stackW*0.8+shift;
  const edgeStyle={width,height:edge,borderRadius:edge/2,backgroundImage:'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)',position:'absolute' as const,boxSizing:'border-box' as const,border:'1px solid #B97700',boxShadow:'inset 0 2px 0 rgba(255,255,255,0.7), 0 3px 6px -2px rgba(120,70,0,0.55)'};
  return <div aria-hidden style={{position:'relative',width:size+stackW*0.2+shift,height:size,flexShrink:0}}>
    <div style={{position:'absolute',left:stackLeft,top:size-stackH,width:stackW,height:stackH}}>
      {Array.from({length:stacked},(_,i)=><div key={i} style={{...edgeStyle,left:i%2?size*0.05:0,top:(stacked-1-i)*step}}/>)}
    </div>
    {Array.from({length:faces},(_,i)=><div key={'f'+i} style={{position:'absolute',left:size*0.2*i,top:0}}><CoinLogo size={size}/></div>)}
  </div>;
}

// The wallet as last loaded, per seller, also kept in this browser: it shows at once, while fresh figures load.
type Kept={summary?:Summary;entries?:Entry[]};
const last=new Map<string,Kept>();
function recall(userId:string):Kept|undefined{
  if(!last.has(userId)&&userId&&typeof window!=='undefined'){try{const raw=localStorage.getItem('wallet:seller:'+userId);if(raw)last.set(userId,JSON.parse(raw))}catch{/* The stored copy is optional. */}}
  return last.get(userId);
}
function remember(userId:string,part:Kept){
  if(!userId)return;
  const next={...recall(userId),...part};last.set(userId,next);
  try{localStorage.setItem('wallet:seller:'+userId,JSON.stringify(next))}catch{/* The stored copy is optional. */}
}
// Loaded ahead of time by Seller Studio, so the Wallet is ready when opened.
export async function loadWalletAhead(userId:string){
  if(!userId||recall(userId))return;
  const [summary,history]=await Promise.all(['coins','coins/history'].map(async path=>{const r=await fetch('/api/buyer/seller/'+path,{cache:'no-store'});return r.ok?r.json():undefined}));
  if(summary)remember(userId,{summary});
  if(Array.isArray(history?.entries))remember(userId,{entries:history.entries});
}

export default function SellerWallet({userId=''}:{userId?:string}){
  const [summary,setSummary]=useState<Summary|null>(()=>recall(userId)?.summary??null);
  const [entries,setEntries]=useState<Entry[]>(()=>recall(userId)?.entries??[]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  // Coin packs are bought in the Android app. The page asks the app to buy, and the app hands the purchase back here.
  const [native,setNative]=useState(false);
  const [buying,setBuying]=useState('');
  const [notice,setNotice]=useState('');
  const [purchaseError,setPurchaseError]=useState('');

  async function load(){
    setLoading(true);setError('');
    try{
      // Each part shows as soon as it arrives: the balance does not wait for the history.
      await Promise.all([
        (async()=>{const a=await fetch('/api/buyer/seller/coins',{cache:'no-store'}),aj=await a.json();if(!a.ok)throw Error(aj.error||'Your wallet could not be loaded.');setSummary(aj);remember(userId,{summary:aj})})(),
        (async()=>{const b=await fetch('/api/buyer/seller/coins/history',{cache:'no-store'}),bj=await b.json();const list:Entry[]=Array.isArray(bj.entries)?bj.entries:[];setEntries(list);remember(userId,{entries:list})})(),
      ]);
    }catch(e){setError(e instanceof Error?e.message:'Your wallet could not be loaded.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{const kept=recall(userId);if(kept?.summary)setSummary(kept.summary);if(kept?.entries)setEntries(kept.entries);void load()},[userId]);
  useEffect(()=>{
    setNative(!!(window as any).ReactNativeWebView);
    const onResult=(event:Event)=>{
      const d=(event as CustomEvent).detail||{};
      if(d.cancelled){setBuying('');return}
      if(d.error){setBuying('');setPurchaseError(d.error);return}
      void (async()=>{
        try{
          const r=await fetch('/api/buyer/seller/coins/purchase',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({productId:d.productId,purchaseToken:d.purchaseToken})});
          const j=await r.json();
          if(!r.ok)throw Error(j.error||'Your coins could not be added. Please try again.');
          (window as any).ReactNativeWebView?.postMessage('agentmart:coin-credited:'+d.purchaseToken);
          setNotice(j.credited===false?'These coins were already added to your wallet.':'Coins added to your wallet.');
          await load();
        }catch(e){setPurchaseError(e instanceof Error?e.message:'Your coins could not be added. Please try again.')}
        finally{setBuying('')}
      })();
    };
    window.addEventListener('agentmart:coin-purchase',onResult);
    // Ask the app for paid packs that never reached the server (the connection dropped, or the app closed), so they are added now.
    (window as any).ReactNativeWebView?.postMessage('agentmart:restore-coins');
    return()=>window.removeEventListener('agentmart:coin-purchase',onResult);
  },[]);
  function buy(productId:string){
    const app=(window as any).ReactNativeWebView;
    if(!app){setPurchaseError('Coin packs are bought in the Android app.');return}
    setNotice('');setPurchaseError('');setBuying(productId);
    app.postMessage('agentmart:buy-coins:'+productId);
  }

  return <section className="seller-wallet" aria-label="Wallet">
    <h1 className="sw-heading">Wallet</h1>

    <div className="sw-hero">
      <Sparkles className="sw-sparkle" size={18} aria-hidden="true"/>
      <div className="sw-hero-top">
        <Wallet size={18} aria-hidden="true"/><span>Your balance</span>
        <button type="button" aria-label="Refresh balance" onClick={()=>void load()} disabled={loading}><RefreshCw size={18}/></button>
      </div>
      <div className="sw-hero-main">
        <div>
          {loading&&!summary?<p className="sw-loading">Loading…</p>:<strong aria-label={`Coin balance: ${summary?.balance??0}`}>{(summary?.balance??0).toLocaleString()}</strong>}
          <span>iSmart coins</span>
        </div>
        <CoinPair size={72} stacked={4}/>
      </div>
    </div>
    {error&&<p role="alert" className="sw-error">{error}</p>}
    {summary&&<p className="sw-tip"><Sparkles size={18} aria-hidden="true"/><span>{`The first ${summary.freeReplies} Airaa replies are free. After that each reply costs ${summary.cost} coins, and Airaa asks before spending them.`}</span></p>}

    <div className="sw-card">
      <h2>Top up</h2>
      <p>Pick a coin pack. Coins are added to your wallet once the purchase is confirmed.</p>
      <div className="sw-packs">
        {Object.entries(summary?.packs??{}).sort((a,b)=>a[1]-b[1]).map(([productId,coins])=><div key={productId} className="sw-pack">
          <CoinPair size={34} stacked={coins>=1000?6:coins>=500?4:2} faces={coins>=500?2:1}/>
          <div><strong>{coins.toLocaleString()}</strong><small>coins</small></div>
          <button type="button" disabled={!native||!!buying} onClick={()=>buy(productId)} aria-label={`Buy ${coins} coins`}>{buying===productId?'Buying…':'Buy'}</button>
        </div>)}
      </div>
      {!native&&<p className="sw-note"><Smartphone size={16} aria-hidden="true"/><span>Coin packs are bought in the Android app.</span></p>}
      {notice&&<p role="status" className="sw-notice">{notice}</p>}
      {purchaseError&&<p role="alert" className="sw-error">{purchaseError}</p>}
    </div>

    <div className="sw-card">
      <h2>History</h2>
      {entries.length===0&&!loading&&<p>Nothing yet. Your starting coins and Airaa replies will show here.</p>}
      {entries.length>0&&<ul className="sw-history">{entries.map(e=>{const added=e.delta>0,Icon=icons[e.reason]||(added?ArrowDown:ArrowUp);return <li key={e.id} className={added?'added':'spent'}>
        <span className="sw-entry-icon"><Icon size={20} aria-hidden="true"/></span>
        <div><strong>{reasons[e.reason]||e.reason}</strong><small>{when(e.created)}</small></div>
        <b aria-label={`${added?'Added':'Spent'} ${Math.abs(e.delta)} coins`}>{added?'+':'−'}{Math.abs(e.delta).toLocaleString()}</b>
      </li>;})}</ul>}
    </div>
  </section>;
}
