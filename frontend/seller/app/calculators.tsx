'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {Banknote,Check,Copy,CreditCard,Ruler,Share2,Tag,TrendingUp,Wallet,ArrowLeftRight} from 'lucide-react';
import {areaUnits,computeEmi,computePurchase,computeYield,convertArea,formatInr,formatNumber,formatPercent,parseNumber,rateFromTotal,totalFromRate,MAX_MONTHS,type AreaUnitId,type Charge} from '../lib/calculators';
import {convert,currencies,getRates,rateSource,type Rates} from '../lib/currency';

// Property calculators for Seller Studio, laid out like the Buyer app's calculators (see calculators.css).
// The arithmetic is shared with the Buyer app (lib/calculators.ts). Nothing typed here is saved or changes a listing,
// and no tax or fee rate is assumed: every figure is typed in.
type Read={value:number|null;error?:string};
function read(text:string,label:string,opts:{required?:boolean;positive?:boolean}={}):Read{
  const p=parseNumber(text);
  if('empty' in p)return opts.required?{value:null,error:`Enter ${label.toLowerCase()}.`}:{value:null};
  if('error' in p)return {value:null,error:`${label}: ${p.error}`};
  if(opts.positive&&p.value<=0)return {value:null,error:`${label} must be greater than zero.`};
  return {value:p.value};
}
const firstError=(...items:Read[])=>items.find(i=>i.error)?.error;

function Field({label,value,onChange,suffix,error,hint}:{label:string;value:string;onChange:(v:string)=>void;suffix?:string;error?:string;hint?:string}){
  return <label className="calc-field"><span className="calc-label">{label}</span><span className={'calc-input'+(error?' bad':'')}><input aria-label={label} inputMode="decimal" value={value} onChange={e=>onChange(e.target.value)} placeholder={hint||'0'}/>{suffix&&<em>{suffix}</em>}</span>{error&&<small className="calc-error" role="alert">{error}</small>}</label>;
}
function Chips<T extends string>({label,options,value,onChange}:{label?:string;options:{value:T;label:string}[];value:T;onChange:(v:T)=>void}){
  return <div className="calc-field">{label&&<span className="calc-label">{label}</span>}<div className="calc-chips" role="group" aria-label={label}>{options.map(o=><button key={o.value} type="button" className={'calc-chip'+(o.value===value?' on':'')} aria-pressed={o.value===value} onClick={()=>onChange(o.value)}>{o.label}</button>)}</div></div>;
}
const unitOptions=areaUnits.map(u=>({value:u.id,label:u.label}));
function Actions({onReset}:{onReset:()=>void}){return <div className="calc-actions"><button type="button" className="calc-reset" onClick={onReset}>Reset</button></div>}

type Row={label:string;value:string;strong?:boolean};
function Results({title,rows,notes}:{title:string;rows:Row[];notes?:string[]}){
  const [copied,setCopied]=useState(false);
  const text=`${title}\n${rows.map(r=>`${r.label}: ${r.value}`).join('\n')}${notes?.length?'\n\n'+notes.join('\n'):''}`;
  const canCopy=typeof navigator!=='undefined'&&!!navigator.clipboard,canShare=typeof navigator!=='undefined'&&typeof navigator.share==='function';
  return <div className="calc-results" role="status"><h3>{title}</h3>
    {rows.map(r=><div className="calc-row" key={r.label}><span className={r.strong?'strong':''}>{r.label}</span><b className={r.strong?'big':''}>{r.value}</b></div>)}
    {notes?.map(n=><p className="calc-note" key={n}>{n}</p>)}
    <div className="calc-share">
      {canCopy&&<button type="button" onClick={()=>{navigator.clipboard.writeText(text).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2000)}).catch(()=>undefined)}}>{copied?<Check size={16}/>:<Copy size={16}/>}{copied?'Copied':'Copy result'}</button>}
      {canShare&&<button type="button" onClick={()=>{navigator.share({text}).catch(()=>undefined)}}><Share2 size={16}/>Share</button>}
    </div></div>;
}
const Err=({children}:{children:ReactNode})=><p className="calc-error" role="alert">{children}</p>;

function Emi(){
  const blank={loan:'',rate:'',tenure:'',unit:'years'},[f,setF]=useState(blank),set=(k:string,v:string)=>setF({...f,[k]:v});
  const loan=read(f.loan,'Loan amount',{required:true}),rate=read(f.rate,'Interest rate',{required:true}),ten=read(f.tenure,'Tenure',{required:true,positive:true});
  const months=ten.value===null?null:Math.round(ten.value*(f.unit==='years'?12:1));
  const err=firstError(loan,rate,ten),started=!!(f.loan||f.rate||f.tenure);
  const out=!err&&loan.value!==null&&rate.value!==null&&months!==null?computeEmi(loan.value,rate.value,months):null;
  return <>
    <Field label="Loan amount" suffix="INR" value={f.loan} onChange={v=>set('loan',v)}/>
    <Field label="Interest rate" suffix="% a year" value={f.rate} onChange={v=>set('rate',v)}/>
    <Field label="Loan tenure" value={f.tenure} onChange={v=>set('tenure',v)} hint={f.unit==='years'?'e.g. 20':'e.g. 240'}/>
    <Chips label="Tenure unit" options={[{value:'years',label:'Years'},{value:'months',label:'Months'}]} value={f.unit} onChange={v=>set('unit',v)}/>
    {started&&err&&<Err>{err}</Err>}
    {out&&('error' in out?<Err>{out.error}</Err>:out.noLoan?<Results title="Loan EMI estimate" rows={[{label:'Loan',value:'No loan required'}]}/>:<Results title="Loan EMI estimate" rows={[{label:'Monthly EMI',value:formatInr(out.emi),strong:true},{label:'Loan amount',value:formatInr(out.principal)},{label:'Total interest',value:formatInr(out.totalInterest)},{label:'Total repayment',value:formatInr(out.totalRepayment)},{label:'Tenure',value:`${out.months} months`}]} notes={[`Estimate only. Tenure can be 1 to ${MAX_MONTHS} months.`]}/>)}
    <Actions onReset={()=>setF(blank)}/></>;
}

function Area(){
  const blank={value:'',from:'sqyd' as AreaUnitId,to:'sqft' as AreaUnitId},[f,setF]=useState(blank);
  const v=read(f.value,'Area',{required:true}),short=(id:AreaUnitId)=>areaUnits.find(u=>u.id===id)!.short;
  const out=v.value!==null?convertArea(v.value,f.from,f.to):null;
  return <>
    <Field label="Area" value={f.value} onChange={x=>setF({...f,value:x})} error={f.value?v.error:undefined}/>
    <Chips label="From" options={unitOptions} value={f.from} onChange={x=>setF({...f,from:x})}/>
    <Chips label="To" options={unitOptions} value={f.to} onChange={x=>setF({...f,to:x})}/>
    {out!==null&&<Results title="Converted area" rows={[{label:`${formatNumber(v.value!,6)} ${short(f.from)} =`,value:`${formatNumber(out,6)} ${short(f.to)}`,strong:true}]} notes={['Regional units (cent, gunta, gaj) are not included because their size differs between regions.']}/>}
    <Actions onReset={()=>setF(blank)}/></>;
}

function Price(){
  const blank={mode:'total',area:'',areaUnit:'sqyd' as AreaUnitId,rate:'',rateUnit:'sqyd' as AreaUnitId,total:''},[f,setF]=useState(blank),set=(k:string,v:string)=>setF({...f,[k]:v});
  const area=read(f.area,'Area',{required:true}),rate=read(f.rate,'Rate',{required:true}),total=read(f.total,'Total price',{required:true});
  const toTotal=f.mode==='total',err=toTotal?firstError(area,rate):firstError(area,total),started=!!(f.area||f.rate||f.total);
  const out=!err&&area.value!==null?toTotal&&rate.value!==null?totalFromRate(area.value,f.areaUnit,rate.value,f.rateUnit):!toTotal&&total.value!==null?rateFromTotal(total.value,area.value,f.areaUnit,f.rateUnit):null:null;
  const unitShort=areaUnits.find(u=>u.id===f.rateUnit)!.short;
  return <>
    <Chips options={[{value:'total',label:'Total price from rate'},{value:'rate',label:'Rate from total price'}]} value={f.mode} onChange={v=>set('mode',v)}/>
    <Field label="Area" value={f.area} onChange={v=>set('area',v)}/>
    <Chips label="Area unit" options={unitOptions} value={f.areaUnit} onChange={v=>setF({...f,areaUnit:v})}/>
    {toTotal?<Field label="Rate per unit" suffix="INR" value={f.rate} onChange={v=>set('rate',v)}/>:<Field label="Total price" suffix="INR" value={f.total} onChange={v=>set('total',v)}/>}
    <Chips label="Rate unit" options={unitOptions} value={f.rateUnit} onChange={v=>setF({...f,rateUnit:v})}/>
    {started&&err&&<Err>{err}</Err>}
    {out&&('error' in out?<Err>{out.error}</Err>:<Results title="Property price" rows={toTotal?[{label:'Total price',value:formatInr(out.total),strong:true},{label:'Area in rate unit',value:`${formatNumber(out.areaInRateUnit,6)} ${unitShort}`}]:[{label:`Rate per ${unitShort}`,value:formatInr(out.rate),strong:true},{label:'Total price',value:formatInr(out.total)}]}/>)}
    <Actions onReset={()=>setF(blank)}/></>;
}

type ChargeRow={label:string;mode:'amount'|'percent';value:string;base:'price'|'loan'};
const starter=():ChargeRow[]=>['Stamp duty','Registration fee','Brokerage','Legal / documentation'].map(label=>({label,mode:'amount',value:'',base:'price'}));
function Cost(){
  const [price,setPrice]=useState(''),[loanText,setLoan]=useState(''),[rows,setRows]=useState<ChargeRow[]>(starter());
  const setRow=(i:number,patch:Partial<ChargeRow>)=>setRows(rows.map((r,j)=>j===i?{...r,...patch}:r));
  const p=read(price,'Property price',{required:true,positive:true}),l=read(loanText,'Planned loan');
  const rowReads=rows.map(r=>read(r.value,r.label||'Charge')),err=firstError(p,l,...rowReads);
  const charges:Charge[]=rows.map((r,i)=>({label:r.label,mode:r.mode,value:rowReads[i].value,base:r.base}));
  const out=!err&&p.value!==null?computePurchase(p.value,charges,l.value):null;
  return <>
    <Field label="Property purchase price" suffix="INR" value={price} onChange={setPrice}/>
    <p className="calc-sub">Additional charges (enter only what applies)</p>
    {rows.map((r,i)=><div key={i} className="calc-charge">
      <Field label={r.label||'Other charge'} suffix={r.mode==='amount'?'INR':'%'} value={r.value} onChange={v=>setRow(i,{value:v})}/>
      <Chips options={[{value:'amount',label:'Amount'},{value:'percent',label:'% of …'}]} value={r.mode} onChange={mode=>setRow(i,{mode})}/>
      {r.mode==='percent'&&<Chips options={[{value:'price',label:'Property price'},{value:'loan',label:'Planned loan'}]} value={r.base} onChange={base=>setRow(i,{base})}/>}
      {i>=4&&<button type="button" className="calc-link remove" onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>Remove</button>}
    </div>)}
    <button type="button" className="calc-link" onClick={()=>setRows([...rows,{label:`Other charge ${rows.length-3}`,mode:'amount',value:'',base:'price'}])}>+ Add another charge</button>
    <Field label="Planned loan (optional)" suffix="INR" value={loanText} onChange={setLoan}/>
    {price&&err&&<Err>{err}</Err>}
    {out&&('error' in out?<Err>{out.error}</Err>:<Results title={out.partial?'Partial estimate':'Purchase cost estimate'} rows={[{label:'Property price',value:formatInr(out.price)},...out.lines.map(x=>({label:x.label,value:x.amount===null?'not entered':formatInr(x.amount)})),{label:'Total additional costs',value:formatInr(out.additional)},{label:'Total purchase cost',value:formatInr(out.totalCost),strong:true},...(out.loanEntered?[{label:'Planned loan',value:formatInr(out.loan)},{label:'Own funds needed',value:formatInr(out.ownFunds)}]:[])]} notes={[out.partial?'Partial estimate: some charges are not entered yet, so the real total is higher.':'Charges are your own estimates. No tax or fee rate is assumed.']}/>)}
    <Actions onReset={()=>{setPrice('');setLoan('');setRows(starter())}}/></>;
}

function Yield(){
  const blank={acq:'',extra:'',rent:'',vacant:'',ops:''},[f,setF]=useState(blank),set=(k:string,v:string)=>setF({...f,[k]:v});
  const acq=read(f.acq,'Property cost',{required:true,positive:true}),extra=read(f.extra,'Additional acquisition costs'),rent=read(f.rent,'Monthly rent',{required:true}),vac=read(f.vacant,'Vacant months'),ops=read(f.ops,'Yearly operating costs');
  const err=firstError(acq,extra,rent,vac,ops),started=Object.values(f).some(Boolean);
  const out=!err&&acq.value!==null&&rent.value!==null?computeYield({acquisition:acq.value,additional:extra.value??0,monthlyRent:rent.value,vacantMonths:vac.value??0,operating:ops.value??0}):null;
  return <>
    <Field label="Property cost" suffix="INR" value={f.acq} onChange={v=>set('acq',v)}/>
    <Field label="Additional acquisition costs (optional)" suffix="INR" value={f.extra} onChange={v=>set('extra',v)}/>
    <Field label="Monthly rent" suffix="INR" value={f.rent} onChange={v=>set('rent',v)}/>
    <Field label="Vacant months a year (optional)" value={f.vacant} onChange={v=>set('vacant',v)} hint="0 to 12"/>
    <Field label="Yearly operating costs (optional)" suffix="INR" value={f.ops} onChange={v=>set('ops',v)}/>
    {started&&err&&<Err>{err}</Err>}
    {out&&('error' in out?<Err>{out.error}</Err>:<Results title="Rental yield estimate" rows={[{label:'Net yield',value:formatPercent(out.netYieldPct),strong:true},{label:'Gross yield',value:formatPercent(out.grossYieldPct)},{label:'Total acquisition cost',value:formatInr(out.totalAcquisition)},{label:'Potential annual rent',value:formatInr(out.potentialRent)},{label:'Rent collected',value:formatInr(out.collectedRent)},{label:'Operating costs',value:formatInr(out.operating)},{label:'Net income',value:formatInr(out.netIncome)}]} notes={['Excludes loan interest, income tax and appreciation.']}/>)}
    <Actions onReset={()=>setF(blank)}/></>;
}

const fmtCur=(code:string,v:number)=>`${code} ${new Intl.NumberFormat(code==='INR'?'en-IN':'en-US',{maximumFractionDigits:code==='JPY'||v>=1000?0:v>=1?2:4}).format(v)}`;
// Converts an amount between currencies using free daily rates. The same currency on both sides needs no rates.
function Currency(){
  const [text,setText]=useState(''),[from,setFrom]=useState('INR'),[to,setTo]=useState('USD'),[data,setData]=useState<Rates|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{let active=true;getRates().then(r=>{if(active)setData(r)}).catch(()=>{if(active)setError('Could not load exchange rates. Check your connection and try again.')});return()=>{active=false}},[attempt]);
  const amount=Number(text.replace(/,/g,'')),same=from===to,valid=text.trim()!==''&&Number.isFinite(amount)&&amount>=0;
  const result=useMemo(()=>valid?(same?amount:data?convert(amount,from,to,data):null):null,[valid,same,data,amount,from,to]);
  const oneUnit=same?1:data?convert(1,from,to,data):null;
  const opts=currencies.map(c=><option key={c.code} value={c.code}>{c.code} – {c.name}</option>);
  return <>
    <Field label="Amount" value={text} onChange={v=>setText(v.replace(/[^0-9.,]/g,''))}/>
    <div className="calc-pair">
      <label className="calc-field"><span className="calc-label">From</span><span className="calc-input"><select aria-label="From currency" value={from} onChange={e=>setFrom(e.target.value)}>{opts}</select></span></label>
      <button type="button" className="calc-swap" aria-label="Swap currencies" onClick={()=>{setFrom(to);setTo(from)}}><ArrowLeftRight size={20}/></button>
      <label className="calc-field"><span className="calc-label">To</span><span className="calc-input"><select aria-label="To currency" value={to} onChange={e=>setTo(e.target.value)}>{opts}</select></span></label>
    </div>
    {!same&&error&&<div className="calc-errorbox"><p>{error}</p><button type="button" className="calc-link" onClick={()=>{setError('');setAttempt(attempt+1)}}>Try again</button></div>}
    {!same&&!data&&!error&&<p className="calc-note">Loading exchange rates…</p>}
    {(same||data)&&<div className="calc-convert" role="status"><small>{valid?`${fmtCur(from,amount)} =`:'—'}</small><strong>{result===null?'—':fmtCur(to,result)}</strong>{oneUnit!==null&&<small>1 {from} = {oneUnit.toLocaleString('en-US',{maximumFractionDigits:6})} {to}</small>}</div>}
    {!same&&!data&&!!error&&<p className="calc-note">Rates are unavailable, so no converted amount is shown.</p>}
    {data&&!same&&<p className="calc-note">Rates: {rateSource}{data.fromCache?' (saved on this device)':''}. Estimate only; banks and exchanges charge their own rates and fees.</p>}
  </>;
}

const tools=[
  {id:'Loan EMI',blurb:'Estimate your monthly loan payment.',Icon:CreditCard},
  {id:'Land Area',blurb:'Convert plot measurements between units.',Icon:Ruler},
  {id:'Property Price',blurb:'Calculate total price or price per unit.',Icon:Tag},
  {id:'Purchase Cost',blurb:'Estimate the full amount needed to buy.',Icon:Wallet},
  {id:'Rental Yield',blurb:'Estimate rental income relative to property cost.',Icon:TrendingUp},
  {id:'Currency',blurb:'Convert amounts using available exchange rates.',Icon:Banknote},
] as const;
export default function Calculators(){
  const [tool,setTool]=useState<string>(tools[0].id),open=tools.find(t=>t.id===tool)!;
  return <div className="calc-page">
    <h2 className="calc-heading">Property Calculator</h2>
    <div className="calc-grid" role="group" aria-label="Calculators">{tools.map(({id,Icon})=><button key={id} type="button" className={'calc-tile'+(id===tool?' on':'')} aria-pressed={id===tool} onClick={()=>setTool(id)}><Icon size={21}/><span>{id}</span></button>)}</div>
    <p className="calc-blurb">{open.blurb}</p>
    <div className="calc-panel" key={tool}>
      {tool==='Loan EMI'&&<Emi/>}{tool==='Land Area'&&<Area/>}{tool==='Property Price'&&<Price/>}{tool==='Purchase Cost'&&<Cost/>}{tool==='Rental Yield'&&<Yield/>}{tool==='Currency'&&<Currency/>}
    </div>
  </div>;
}
