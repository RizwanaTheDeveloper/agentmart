'use client';
// The Seller wallet: the coins left for Airaa, and the history of what Airaa used. Sellers start with 30 coins.
import {useEffect,useState} from 'react';

type Entry={id:string;delta:number;reason:string;ref:string;created:string};
type Summary={balance:number;cost:number;freeReplies:number;starter:number};

const reasons:Record<string,string>={starter:'Starting coins',airaa:'Airaa reply',refund:'Refund',manual:'Manual grant'};

export default function SellerWallet(){
  const [summary,setSummary]=useState<Summary|null>(null);
  const [entries,setEntries]=useState<Entry[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);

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

  return <section style={{display:'grid',gap:16,maxWidth:640}} aria-label="Wallet">
    <div>
      <h1 style={{fontSize:26,margin:0,color:'#2a2140'}}>Wallet</h1>
      <p style={{margin:'4px 0 0',color:'#6b6480',fontSize:14}}>Coins are used by Airaa, your assistant.</p>
    </div>
    {error&&<p role="alert" style={{color:'#b3261e',margin:0}}>{error}</p>}
    <div style={{borderRadius:24,padding:20,background:'linear-gradient(160deg,#FFFFFF 0%,#F3ECFF 100%)',border:'1px solid #E7DEF7',display:'grid',gap:6}}>
      <span style={{color:'#6b6480',fontSize:14}}>Your balance</span>
      <span style={{fontSize:44,color:'#2a2140'}}>{loading&&!summary?'…':summary?.balance??0}<span style={{fontSize:16,color:'#7A3DD8',marginLeft:8}}>coins</span></span>
      {summary&&<span style={{color:'#6b6480',fontSize:13}}>The first {summary.freeReplies} Airaa replies are free. After that each reply costs {summary.cost} coins, and Airaa asks before spending them.</span>}
      <button type="button" onClick={()=>void load()} disabled={loading} style={{justifySelf:'start',marginTop:6,border:'1.5px solid #7A3DD8',color:'#7A3DD8',background:'transparent',borderRadius:999,padding:'6px 14px',fontSize:13,cursor:'pointer',opacity:loading?0.6:1}}>Refresh balance</button>
    </div>
    <div style={{borderRadius:24,padding:18,background:'#FFFFFF',border:'1px solid #E7DEF7',display:'grid',gap:10}}>
      <h2 style={{fontSize:18,margin:0,color:'#2a2140'}}>History</h2>
      {entries.length===0&&!loading&&<p style={{margin:0,color:'#6b6480',fontSize:14}}>Nothing yet. Your starting coins and Airaa replies will show here.</p>}
      {entries.map(e=><div key={e.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'10px 12px',borderRadius:16,background:'#F8F4FF'}}>
        <div style={{display:'grid',gap:2}}>
          <span style={{color:'#2a2140',fontSize:15}}>{reasons[e.reason]||e.reason}</span>
          <span style={{color:'#6b6480',fontSize:12}}>{new Date(e.created).toLocaleString()}</span>
        </div>
        <span style={{fontSize:17,color:e.delta>0?'#1E9E6A':'#B3261E'}}>{e.delta>0?'+':''}{e.delta}</span>
      </div>)}
    </div>
  </section>;
}
