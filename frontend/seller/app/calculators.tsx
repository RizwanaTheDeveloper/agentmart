'use client';
import {useEffect,useMemo,useState} from 'react';
import SegmentedSelector from './segmented-selector';
import {areaUnits,computeEmi,computePurchase,computeYield,convertArea,formatInr,formatNumber,formatPercent,parseNumber,rateFromTotal,totalFromRate,MAX_MONTHS,type AreaUnitId,type Charge} from '../lib/calculators';
import {convert,currencies,getRates,rateSource,type Rates} from '../lib/currency';

// Property calculators for Seller Studio: the same rules as the buyer app (shared arithmetic in lib/calculators.ts).
// Nothing typed here is saved or changes a listing, and no tax or fee rate is assumed: every figure is typed in.
type Read={value:number|null;error?:string};
function read(text:string,label:string,opts:{required?:boolean;positive?:boolean}={}):Read{
  const p=parseNumber(text);
  if('empty' in p)return opts.required?{value:null,error:`Enter ${label.toLowerCase()}.`}:{value:null};
  if('error' in p)return {value:null,error:`${label}: ${p.error}`};
  if(opts.positive&&p.value<=0)return {value:null,error:`${label} must be greater than zero.`};
  return {value:p.value};
}
function NumField({label,value,onChange,suffix,error,hint}:{label:string;value:string;onChange:(v:string)=>void;suffix?:string;error?:string;hint?:string}){
  return <label className="field"><span>{label}{suffix?` (${suffix})`:''}</span><input aria-label={label} inputMode="decimal" value={value} onChange={e=>onChange(e.target.value)} placeholder={hint}/>{error&&<small className="error" role="alert">{error}</small>}</label>;
}
function UnitSelect({label,value,onChange}:{label:string;value:AreaUnitId;onChange:(v:AreaUnitId)=>void}){
  return <label className="field"><span>{label}</span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value as AreaUnitId)}>{areaUnits.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}</select></label>;
}
function Results({rows,note}:{rows:[string,string][];note?:string}){
  return <div className="panel padded" role="status" style={{marginTop:14}}>{rows.map(([k,v])=><div key={k} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'6px 0'}}><span>{k}</span><strong>{v}</strong></div>)}{note&&<p className="muted" style={{marginTop:8}}>{note}</p>}</div>;
}
const firstError=(...items:Read[])=>items.find(i=>i.error)?.error;

function Emi(){
  const [f,setF]=useState({loan:'',rate:'',tenure:'',unit:'years'}),set=(k:string,v:string)=>setF({...f,[k]:v});
  const loan=read(f.loan,'Loan amount',{required:true}),rate=read(f.rate,'Interest rate',{required:true}),ten=read(f.tenure,'Tenure',{required:true,positive:true});
  const months=ten.value===null?null:Math.round(ten.value*(f.unit==='years'?12:1));
  const err=firstError(loan,rate,ten),started=!!(f.loan||f.rate||f.tenure);
  const out=!err&&loan.value!==null&&rate.value!==null&&months!==null?computeEmi(loan.value,rate.value,months):null;
  return <section className="panel padded"><div className="form-grid">
    <NumField label="Loan amount" suffix="INR" value={f.loan} onChange={v=>set('loan',v)}/>
    <NumField label="Interest rate" suffix="% a year" value={f.rate} onChange={v=>set('rate',v)}/>
    <NumField label="Loan tenure" value={f.tenure} onChange={v=>set('tenure',v)} hint={f.unit==='years'?'e.g. 20':'e.g. 240'}/>
    <label className="field"><span>Tenure unit</span><select aria-label="Tenure unit" value={f.unit} onChange={e=>set('unit',e.target.value)}><option value="years">Years</option><option value="months">Months</option></select></label>
  </div>
  {started&&err&&<p className="error" role="alert">{err}</p>}
  {out&&('error' in out?<p className="error" role="alert">{out.error}</p>:out.noLoan?<Results rows={[['Loan','No loan required']]}/>:<Results rows={[['Monthly EMI',formatInr(out.emi)],['Loan amount',formatInr(out.principal)],['Total interest',formatInr(out.totalInterest)],['Total repayment',formatInr(out.totalRepayment)],['Tenure',`${out.months} months`]]} note={`Estimate only. Tenure can be 1 to ${MAX_MONTHS} months.`}/>)}
  <button className="btn secondary" type="button" onClick={()=>setF({loan:'',rate:'',tenure:'',unit:'years'})}>Reset</button></section>;
}

function Area(){
  const [f,setF]=useState({value:'',from:'sqyd' as AreaUnitId,to:'sqft' as AreaUnitId});
  const v=read(f.value,'Area',{required:true});
  const out=v.value!==null?convertArea(v.value,f.from,f.to):null,short=(id:AreaUnitId)=>areaUnits.find(u=>u.id===id)!.short;
  return <section className="panel padded"><div className="form-grid">
    <NumField label="Area" value={f.value} onChange={x=>setF({...f,value:x})} error={f.value?v.error:undefined}/>
    <span/><UnitSelect label="From" value={f.from} onChange={x=>setF({...f,from:x})}/><UnitSelect label="To" value={f.to} onChange={x=>setF({...f,to:x})}/>
  </div>
  {out!==null&&<Results rows={[[`${formatNumber(v.value!,6)} ${short(f.from)} =`,`${formatNumber(out,6)} ${short(f.to)}`]]} note="Regional units (cent, gunta, gaj) are not included because their size differs between regions."/>}</section>;
}

function Price(){
  const [f,setF]=useState({mode:'total',area:'',areaUnit:'sqyd' as AreaUnitId,rate:'',rateUnit:'sqyd' as AreaUnitId,total:''}),set=(k:string,v:string)=>setF({...f,[k]:v});
  const area=read(f.area,'Area',{required:true}),rate=read(f.rate,'Rate',{required:true}),total=read(f.total,'Total price',{required:true});
  const toTotal=f.mode==='total',err=toTotal?firstError(area,rate):firstError(area,total),started=!!(f.area||f.rate||f.total);
  const out=!err&&area.value!==null?toTotal&&rate.value!==null?totalFromRate(area.value,f.areaUnit,rate.value,f.rateUnit):!toTotal&&total.value!==null?rateFromTotal(total.value,area.value,f.areaUnit,f.rateUnit):null:null;
  const unitShort=areaUnits.find(u=>u.id===f.rateUnit)!.short;
  return <section className="panel padded"><SegmentedSelector ariaLabel="Price calculation" value={f.mode} onChange={v=>set('mode',v)} options={[{value:'total',label:'Total price from rate'},{value:'rate',label:'Rate from total price'}]}/>
  <div className="form-grid">
    <NumField label="Area" value={f.area} onChange={v=>set('area',v)}/><UnitSelect label="Area unit" value={f.areaUnit} onChange={v=>setF({...f,areaUnit:v})}/>
    {toTotal?<NumField label="Rate per unit" suffix="INR" value={f.rate} onChange={v=>set('rate',v)}/>:<NumField label="Total price" suffix="INR" value={f.total} onChange={v=>set('total',v)}/>}
    <UnitSelect label="Rate unit" value={f.rateUnit} onChange={v=>setF({...f,rateUnit:v})}/>
  </div>
  {started&&err&&<p className="error" role="alert">{err}</p>}
  {out&&('error' in out?<p className="error" role="alert">{out.error}</p>:<Results rows={toTotal?[['Total price',formatInr(out.total)],['Area in rate unit',`${formatNumber(out.areaInRateUnit,6)} ${unitShort}`]]:[[`Rate per ${unitShort}`,formatInr(out.rate)],['Total price',formatInr(out.total)]]}/>)}</section>;
}

type Row={label:string;mode:'amount'|'percent';value:string;base:'price'|'loan'};
const starter=():Row[]=>['Stamp duty','Registration fee','Brokerage','Legal / documentation'].map(label=>({label,mode:'amount',value:'',base:'price'}));
function Cost(){
  const [price,setPrice]=useState(''),[loanText,setLoan]=useState(''),[rows,setRows]=useState<Row[]>(starter());
  const setRow=(i:number,patch:Partial<Row>)=>setRows(rows.map((r,j)=>j===i?{...r,...patch}:r));
  const p=read(price,'Property price',{required:true,positive:true}),l=read(loanText,'Planned loan');
  const rowReads=rows.map(r=>read(r.value,r.label||'Charge')),err=firstError(p,l,...rowReads);
  const charges:Charge[]=rows.map((r,i)=>({label:r.label,mode:r.mode,value:rowReads[i].value,base:r.base}));
  const out=!err&&p.value!==null?computePurchase(p.value,charges,l.value):null;
  return <section className="panel padded"><NumField label="Property purchase price" suffix="INR" value={price} onChange={setPrice}/>
  <h3>Additional charges (enter only what applies)</h3>
  {rows.map((r,i)=><div key={i} className="form-grid" style={{alignItems:'end'}}>
    <NumField label={r.label||'Other charge'} suffix={r.mode==='amount'?'INR':'%'} value={r.value} onChange={v=>setRow(i,{value:v})}/>
    <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',marginBottom:17}}>
      <select aria-label={`${r.label} type`} value={r.mode} onChange={e=>setRow(i,{mode:e.target.value as Row['mode']})}><option value="amount">Amount</option><option value="percent">% of …</option></select>
      {r.mode==='percent'&&<select aria-label={`${r.label} base`} value={r.base} onChange={e=>setRow(i,{base:e.target.value as Row['base']})}><option value="price">Property price</option><option value="loan">Planned loan</option></select>}
      {i>=4&&<button className="btn secondary" type="button" onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>Remove</button>}
    </div></div>)}
  <button className="btn secondary" type="button" onClick={()=>setRows([...rows,{label:`Other charge ${rows.length-3}`,mode:'amount',value:'',base:'price'}])}>+ Add another charge</button>
  <NumField label="Planned loan (optional)" suffix="INR" value={loanText} onChange={setLoan}/>
  {price&&err&&<p className="error" role="alert">{err}</p>}
  {out&&('error' in out?<p className="error" role="alert">{out.error}</p>:<Results rows={[['Property price',formatInr(out.price)],...out.lines.map(x=>[x.label,x.amount===null?'not entered':formatInr(x.amount)] as [string,string]),['Total additional costs',formatInr(out.additional)],['Total purchase cost',formatInr(out.totalCost)],...(out.loanEntered?[['Planned loan',formatInr(out.loan)],['Own funds needed',formatInr(out.ownFunds)]] as [string,string][]:[])]} note={out.partial?'Partial estimate: some charges are not entered yet, so the real total is higher.':'Charges are your own estimates. No tax or fee rate is assumed.'}/>)}
  <button className="btn secondary" type="button" onClick={()=>{setPrice('');setLoan('');setRows(starter())}}>Reset</button></section>;
}

function Yield(){
  const blank={acq:'',extra:'',rent:'',vacant:'',ops:''},[f,setF]=useState(blank),set=(k:string,v:string)=>setF({...f,[k]:v});
  const acq=read(f.acq,'Property cost',{required:true,positive:true}),extra=read(f.extra,'Additional acquisition costs'),rent=read(f.rent,'Monthly rent',{required:true}),vac=read(f.vacant,'Vacant months'),ops=read(f.ops,'Yearly operating costs');
  const err=firstError(acq,extra,rent,vac,ops),started=Object.values(f).some(Boolean);
  const out=!err&&acq.value!==null&&rent.value!==null?computeYield({acquisition:acq.value,additional:extra.value??0,monthlyRent:rent.value,vacantMonths:vac.value??0,operating:ops.value??0}):null;
  return <section className="panel padded"><div className="form-grid">
    <NumField label="Property cost" suffix="INR" value={f.acq} onChange={v=>set('acq',v)}/><NumField label="Additional acquisition costs (optional)" suffix="INR" value={f.extra} onChange={v=>set('extra',v)}/>
    <NumField label="Monthly rent" suffix="INR" value={f.rent} onChange={v=>set('rent',v)}/><NumField label="Vacant months a year (optional)" value={f.vacant} onChange={v=>set('vacant',v)} hint="0 to 12"/>
    <NumField label="Yearly operating costs (optional)" suffix="INR" value={f.ops} onChange={v=>set('ops',v)}/>
  </div>
  {started&&err&&<p className="error" role="alert">{err}</p>}
  {out&&('error' in out?<p className="error" role="alert">{out.error}</p>:<Results rows={[['Total acquisition cost',formatInr(out.totalAcquisition)],['Potential annual rent',formatInr(out.potentialRent)],['Rent collected',formatInr(out.collectedRent)],['Operating costs',formatInr(out.operating)],['Net income',formatInr(out.netIncome)],['Gross yield',formatPercent(out.grossYieldPct)],['Net yield',formatPercent(out.netYieldPct)]]} note="Excludes loan interest, income tax and appreciation."/>)}
  <button className="btn secondary" type="button" onClick={()=>setF(blank)}>Reset</button></section>;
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
  return <section className="panel padded"><div className="form-grid">
    <NumField label="Amount" value={text} onChange={v=>setText(v.replace(/[^0-9.,]/g,''))} hint="0"/><span/>
    <label className="field"><span>From</span><select aria-label="From currency" value={from} onChange={e=>setFrom(e.target.value)}>{opts}</select></label>
    <label className="field"><span>To</span><select aria-label="To currency" value={to} onChange={e=>setTo(e.target.value)}>{opts}</select></label>
  </div>
  <button className="btn secondary" type="button" onClick={()=>{setFrom(to);setTo(from)}}>⇄ Swap currencies</button>
  {!same&&error&&<p className="error" role="alert">{error} <button className="btn secondary" type="button" onClick={()=>{setError('');setAttempt(attempt+1)}}>Try again</button></p>}
  {!same&&!data&&!error&&<p className="muted">Loading exchange rates…</p>}
  {(same||data)&&valid&&result!==null&&<Results rows={[[`${fmtCur(from,amount)} =`,fmtCur(to,result)],...(oneUnit!==null?[[`1 ${from} =`,`${oneUnit.toLocaleString('en-US',{maximumFractionDigits:6})} ${to}`] as [string,string]]:[])]} note={data&&!same?`Rates: ${rateSource}${data.fromCache?' (saved on this device)':''}. Estimate only; banks and exchanges charge their own rates and fees.`:undefined}/>}
  {!same&&!data&&!!error&&<p className="muted">Rates are unavailable, so no converted amount is shown.</p>}</section>;
}

const tools=[['Loan EMI','Estimate your monthly loan payment.'],['Land Area','Convert plot measurements between units.'],['Property Price','Calculate total price or price per unit.'],['Purchase Cost','Estimate the full amount needed to buy.'],['Rental Yield','Estimate rental income relative to property cost.'],['Currency','Convert amounts using available exchange rates.']] as const;
export default function Calculators(){
  const [tool,setTool]=useState<string>(tools[0][0]);
  return <><SegmentedSelector className="research-selector" ariaLabel="Calculators" value={tool} onChange={setTool} options={tools.map(([name])=>({value:name,label:name}))}/>
  <p className="muted">{tools.find(([name])=>name===tool)![1]}</p>
  {tool==='Loan EMI'&&<Emi/>}{tool==='Land Area'&&<Area/>}{tool==='Property Price'&&<Price/>}{tool==='Purchase Cost'&&<Cost/>}{tool==='Rental Yield'&&<Yield/>}{tool==='Currency'&&<Currency/>}</>;
}
