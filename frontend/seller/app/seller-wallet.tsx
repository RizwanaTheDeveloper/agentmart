'use client';
// The Seller wallet, styled like the buyer app's Wallet: the same colours, cards, coin logo and history rows.
// Sellers get 30 starting coins. Their coins are used by Airaa.
import {useEffect,useState} from 'react';
import {ArrowDown,ArrowUp,RefreshCw} from 'lucide-react';

type Entry={id:string;delta:number;reason:string;ref:string;created:string};
type Summary={balance:number;cost:number;freeReplies:number;starter:number;packs:Record<string,number>};
// Pastel tints for the pack tiles, the same as the buyer wallet.
const packTints=['#FFE6F2','#EBE3FF','#E0F8EE'];

const C={green:'#6534DC',deep:'#302642',ink:'#2E2945',muted:'#716B82',line:'#EDE3F1',surface:'#FFFFFF',soft:'#EFE7FB',danger:'#AA354D',emerald:'#187D68'};
const page='radial-gradient(ellipse at 1% 0%, #C9E1FB 0%, transparent 60%), radial-gradient(ellipse at 100% 20%, #FFE4CC 0%, transparent 55%), linear-gradient(180deg, #E8E8FA 0%, #FDEBF2 55%, #FFF2F7 100%)';
const softGradient='linear-gradient(105deg, #EDE2FF, #FFDDF1)';
const reasons:Record<string,string>={starter:'Starting coins',airaa:'Airaa reply',refund:'Refund',manual:'Manual grant'};

// The iSmart coin: a polished gold coin with a bright face and an engraved "iS".
function CoinLogo({size}:{size:number}){
  const rim=Math.max(2,size*0.09);
  return <div style={{width:size,height:size,borderRadius:size/2,backgroundImage:'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)',display:'flex',alignItems:'center',justifyContent:'center',boxShadow:'0 8px 16px -6px rgba(185,119,0,0.9)',flexShrink:0}}>
    <div style={{width:size-rim*2,height:size-rim*2,borderRadius:size/2,backgroundImage:'linear-gradient(160deg, #FFF3A6 0%, #FFD23F 50%, #E8A000 100%)',border:'1px solid rgba(255,255,255,0.7)',display:'flex',alignItems:'center',justifyContent:'center'}}>
      <span style={{color:'#FFF9DC',fontSize:size*0.34,letterSpacing:-size*0.01,textShadow:`0 ${size*0.03}px 0 #A8640A`,lineHeight:1}}>iS</span>
    </div>
  </div>;
}

// Gold coins: one or two face-up coins on the left, and a stack of edge-on coins on the right.
function CoinPair({size,stacked=2,faces=1}:{size:number;stacked?:number;faces?:number}){
  const width=size*0.86,edge=size*0.3,gap=size*0.02,stackW=width+size*0.05;
  const step=stacked>2?edge*0.6:edge+gap,stackH=edge+step*(stacked-1),shift=size*0.2*(faces-1),stackLeft=size-stackW*0.8+shift;
  const edgeStyle={width,height:edge,borderRadius:edge/2,backgroundImage:'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)',position:'absolute' as const};
  return <div aria-hidden style={{position:'relative',width:size+stackW*0.2+shift,height:size,flexShrink:0}}>
    <div style={{position:'absolute',left:stackLeft,top:size-stackH,width:stackW,height:stackH}}>
      {Array.from({length:stacked},(_,i)=><div key={i} style={{...edgeStyle,left:i%2?size*0.05:0,top:(stacked-1-i)*step}}/>)}
    </div>
    {Array.from({length:faces},(_,i)=><div key={'f'+i} style={{position:'absolute',left:size*0.2*i,top:0}}><CoinLogo size={size}/></div>)}
  </div>;
}

const card={width:'100%',maxWidth:560,alignSelf:'center' as const,borderRadius:26,border:`1px solid ${C.line}`,background:C.surface,padding:18,display:'grid',gap:12,boxShadow:'0 12px 26px -16px rgba(101,52,220,0.4)',boxSizing:'border-box' as const};

export default function SellerWallet(){
  const [summary,setSummary]=useState<Summary|null>(null);
  const [entries,setEntries]=useState<Entry[]>([]);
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
      const [a,b]=await Promise.all([fetch('/api/buyer/seller/coins',{cache:'no-store'}),fetch('/api/buyer/seller/coins/history',{cache:'no-store'})]);
      const aj=await a.json(),bj=await b.json();
      if(!a.ok)throw Error(aj.error||'Your wallet could not be loaded.');
      setSummary(aj);setEntries(Array.isArray(bj.entries)?bj.entries:[]);
    }catch(e){setError(e instanceof Error?e.message:'Your wallet could not be loaded.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{void load()},[]);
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
          setNotice('Coins added to your wallet.');
          await load();
        }catch(e){setPurchaseError(e instanceof Error?e.message:'Your coins could not be added. Please try again.')}
        finally{setBuying('')}
      })();
    };
    window.addEventListener('agentmart:coin-purchase',onResult);
    return()=>window.removeEventListener('agentmart:coin-purchase',onResult);
  },[]);
  function buy(productId:string){
    const app=(window as any).ReactNativeWebView;
    if(!app){setPurchaseError('Coin packs are bought in the Android app.');return}
    setNotice('');setPurchaseError('');setBuying(productId);
    app.postMessage('agentmart:buy-coins:'+productId);
  }

  return <section aria-label="Wallet" style={{minHeight:'100%',backgroundImage:page,padding:'8px 14px 32px',display:'grid',gap:12,alignContent:'start'}}>
    <div style={{display:'flex',alignItems:'center',gap:8,paddingTop:4}}>
      <h1 style={{color:C.ink,fontSize:24,fontWeight:400,margin:0,flex:1}}>Wallet</h1>
      <button type="button" aria-label="Refresh balance" onClick={()=>void load()} disabled={loading} style={{width:44,height:44,borderRadius:22,border:'none',background:C.surface,display:'flex',alignItems:'center',justifyContent:'center',boxShadow:'0 6px 14px -8px rgba(101,52,220,0.45)',cursor:'pointer',opacity:loading?0.5:1}}>
        <RefreshCw size={20} color={C.ink}/>
      </button>
    </div>

    {error&&<p role="alert" style={{color:C.danger,margin:0,fontSize:14,maxWidth:560,alignSelf:'center',width:'100%'}}>{error}</p>}

    <div style={{...card,backgroundColor:C.soft,backgroundImage:softGradient,gap:8}}>
      <span style={{color:C.muted,fontSize:14,letterSpacing:0.4}}>Your balance</span>
      <div style={{display:'grid',justifyItems:'center',gap:4,padding:'6px 0'}}>
        {loading&&!summary?<span style={{color:C.muted,fontSize:14}}>Loading…</span>:<>
          <CoinPair size={40}/>
          <span aria-label={`Coin balance: ${summary?.balance??0}`} style={{color:C.deep,fontSize:52,lineHeight:'60px'}}>{summary?.balance??0}</span>
          <span style={{marginTop:4,background:C.surface,borderRadius:999,padding:'5px 14px',border:`1px solid ${C.line}`,color:C.green,fontSize:14}}>iSmart coins</span>
        </>}
      </div>
      {summary&&<span style={{color:C.muted,fontSize:13,lineHeight:'19px'}}>The first {summary.freeReplies} Airaa replies are free. After that each reply costs {summary.cost} coins, and Airaa asks before spending them.</span>}
    </div>

    <div style={card}>
      <h2 style={{color:C.ink,fontSize:22,fontWeight:400,margin:0}}>Top up</h2>
      <p style={{color:C.muted,fontSize:15,lineHeight:'23px',margin:0}}>Pick a coin pack. Coins are added to your wallet once the purchase is confirmed.</p>
      <div style={{display:'flex',flexWrap:'wrap',gap:10}}>
        {Object.entries(summary?.packs??{}).map(([productId,coins],index)=><div key={productId} style={{flexGrow:1,flexBasis:'30%',minWidth:0,display:'flex',flexDirection:'column',alignItems:'center',gap:8,padding:'16px 8px',borderRadius:22,background:packTints[index%packTints.length],boxShadow:'0 10px 20px -14px rgba(101,52,220,0.5)'}}>
          <CoinPair size={26} stacked={coins>=1000?6:coins>=500?4:2} faces={coins>=500?2:1}/>
          <span style={{color:C.deep,fontSize:24,lineHeight:'28px',textAlign:'center'}}>{coins}</span>
          <button type="button" disabled={!native||!!buying} onClick={()=>buy(productId)} aria-label={`Buy ${coins} coins`} style={{border:'none',borderRadius:999,padding:'9px 16px',minHeight:40,fontSize:14,color:native&&!buying?'#FFFFFF':C.muted,background:native&&!buying?'linear-gradient(105deg, #6534DC, #C923C3)':C.surface,cursor:native&&!buying?'pointer':'not-allowed',boxShadow:native&&!buying?'0 10px 18px -10px rgba(201,35,195,0.8)':'none'}}>{buying===productId?'Buying…':'Buy'}</button>
        </div>)}
      </div>
      {!native&&<p style={{color:C.muted,fontSize:13,lineHeight:'19px',margin:0}}>Coin packs are bought in the Android app.</p>}
      {notice&&<p role="status" style={{color:C.emerald,fontSize:14,margin:0}}>{notice}</p>}
      {purchaseError&&<p role="alert" style={{color:C.danger,fontSize:14,margin:0}}>{purchaseError}</p>}
    </div>

    <div style={card}>
      <h2 style={{color:C.ink,fontSize:22,fontWeight:400,margin:0}}>History</h2>
      {entries.length===0&&!loading&&<p style={{color:C.muted,fontSize:14,margin:0}}>Nothing yet. Your starting coins and Airaa replies will show here.</p>}
      {entries.map(e=>{const spent=e.delta<0;return <div key={e.id} style={{display:'flex',alignItems:'center',gap:12,border:`1px solid ${C.line}`,borderRadius:20,padding:'12px 14px',background:spent?C.surface:C.soft}}>
        <div style={{width:44,height:44,borderRadius:22,background:C.surface,display:'flex',alignItems:'center',justifyContent:'center',boxShadow:'0 4px 10px -6px rgba(101,52,220,0.5)',flexShrink:0}}>
          {spent?<ArrowUp size={20} color={C.danger}/>:<ArrowDown size={20} color={C.green}/>}
        </div>
        <div style={{flex:1,minWidth:0,display:'grid',gap:2}}>
          <span style={{color:C.ink,fontSize:16}}>{reasons[e.reason]||e.reason}</span>
          <span style={{color:C.muted,fontSize:12}}>{new Date(e.created).toLocaleString()}</span>
        </div>
        <span style={{fontSize:17,color:spent?C.danger:C.emerald}}>{e.delta>0?'+':''}{e.delta}</span>
      </div>;})}
    </div>
  </section>;
}
