'use client';
import {useState} from 'react';
import {CircleAlert,CircleCheck,Info,ShieldCheck} from 'lucide-react';
import {Field,formData} from './ui';
import {courtCaseLines,courtCaseNote,courtCnr,courtHasNames,courtNameNote,type CourtCase} from '../../shared/court-case';
import {legalDisclaimer,legalSections,type LegalAnswer,type LegalSection} from '../../shared/legal-report';
import {lookupKinds,lookupSection,type LookupAnswer,type LookupKind,type LookupSection} from '../../shared/record-lookup';
import {indianStates} from '../../shared/states';

const icons={warn:CircleAlert,clear:CircleCheck,info:Info},colors={warn:'#b4530a',clear:'#15803d',info:'#5b5bd6'};
const fill=(text:string,values?:Record<string,string|number>)=>text.replace(/\{(\w+)\}/g,(whole,name:string)=>values&&name in values?String(values[name]):whole);

async function load<T>(path:string,query:Record<string,string>){
  const response=await fetch('/api/buyer/register/'+path+'?'+new URLSearchParams(query)),data=await response.json() as T&{error?:string};
  if(!response.ok)throw Error(data.error||'Could not load this record. Try again later.');
  return data as T;
}

function Section({section:x}:{section:LegalSection|LookupSection}){
  const Icon=icons[x.tone],lines='lines' in x?x.lines:[];
  return <div style={{display:'flex',gap:10,padding:'12px 0',borderTop:'1px solid rgba(128,128,160,.25)'}}>
    <Icon size={20} color={colors[x.tone]} style={{flexShrink:0,marginTop:2}} aria-hidden="true"/>
    <div><strong>{x.title}</strong><p style={{margin:'2px 0',fontWeight:x.tone==='warn'?700:400}}>{fill(x.summary.text,x.summary.values)}</p>{x.items.length+lines.length>0&&<ul className="muted" style={{margin:'4px 0 0',paddingLeft:18}}>{x.items.map((item,i)=><li key={i}>{item}</li>)}{lines.map((line,i)=><li key={'l'+i}>{fill(line.text,line.values)}</li>)}</ul>}</div>
  </div>;
}

// One record by its number: a RERA agent, a building plan, a property-tax record, or the housing societies of a city.
export function MoreChecks(){
  const [kind,setKind]=useState<LookupKind>('agent'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[answer,setAnswer]=useState<LookupAnswer|null>(null);
  const chosen=lookupKinds.find(x=>x.kind===kind)!;
  async function check(query:Record<string,string>){
    setBusy(true);setError('');setAnswer(null);
    try{setAnswer(await load<LookupAnswer>('lookup',query))}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  return <section className="panel padded" style={{marginBottom:16}}>
    <h2>More checks</h2>
    <div className="row" style={{justifyContent:'flex-start',gap:8,flexWrap:'wrap',marginBottom:12}}>{lookupKinds.map(x=><button key={x.kind} type="button" className={'btn'+(x.kind===kind?'':' light')} aria-pressed={x.kind===kind} disabled={busy} onClick={()=>{setKind(x.kind);setAnswer(null);setError('')}}>{x.label}</button>)}</div>
    <form onSubmit={e=>{const f=formData(e);void check({kind,state:f.state,number:String(f.number).trim()})}}>
      <div className="form-grid">
        <Field label="State" name="state" value="Andhra Pradesh" options={indianStates}/>
        <Field key={kind} label={chosen.field} name="number" placeholder={chosen.example} required minLength={3} maxLength={120}/>
      </div>
      <button className="btn" disabled={busy} style={{marginTop:12}}>{busy?'Checking records…':'Check this record'}</button>
    </form>
    {error&&<p className="error" role="alert">{error}</p>}
    {answer&&<div style={{marginTop:16}} aria-live="polite"><Section section={lookupSection(answer)}/><p className="muted"><small>{answer.source}{answer.fetchedAt?' · '+answer.fetchedAt.slice(0,10):''}</small></p></div>}
  </section>;
}

// A court case by its CNR number (eCourtsIndia).
export function CourtCaseStatus(){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[found,setFound]=useState<CourtCase|null>(null);
  async function check(value:string){
    const cnr=courtCnr(value);
    setFound(null);
    if(!cnr){setError('Enter the 16-character CNR number, such as APGN010001232024.');return}
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/buyer/court/case?cnr='+cnr),data=await response.json() as CourtCase&{error?:string};
      if(!response.ok)throw Error(data.error||'Could not load this record. Try again later.');
      setFound(data);
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  return <section className="panel padded" style={{marginBottom:16}}>
    <h2>Court case status</h2>
    <p className="muted">Enter the CNR number printed on the case papers to see its status and hearing dates.</p>
    <form onSubmit={e=>{const f=formData(e);void check(String(f.cnr))}}>
      <div className="form-grid"><Field label="CNR number" name="cnr" placeholder="APGN010001232024" required maxLength={24}/></div>
      <button className="btn" disabled={busy} style={{marginTop:12}}>{busy?'Checking records…':'Check this case'}</button>
    </form>
    {error&&<p className="error" role="alert">{error}</p>}
    {found&&<div style={{marginTop:16}} aria-live="polite">
      <ul>{courtCaseLines(found).map(([label,value])=><li key={label}><strong>{label}:</strong> {value}</li>)}</ul>
      {courtHasNames(found)&&<p className="muted"><small>{courtNameNote}</small></p>}
      {!!found.orderList?.length&&<><h3>Orders</h3><ul>{found.orderList.map((x,i)=><li key={i}>{x.date&&<>{x.date} · </>}<span>{x.type}</span></li>)}</ul></>}
      {found.hearings.length>0&&<><h3>Hearing history</h3><ul>{found.hearings.map((x,i)=><li key={i}>{[x.date,x.purpose,x.note].filter(Boolean).join(' · ')}</li>)}</ul></>}
      <p className="muted"><small>{courtCaseNote}</small></p>
      <p className="muted"><small>{found.source}{found.fetchedAt?' · '+found.fetchedAt.slice(0,10):''}</small></p>
    </div>}
  </section>;
}

// Checks any plot against government lists and records (India Property Register). Uses the seller's own sign-in on this server.
export default function LegalCheck(){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[answer,setAnswer]=useState<LegalAnswer|null>(null),[asked,setAsked]=useState<Record<string,string>>({});
  async function check(query:Record<string,string>){
    setBusy(true);setError('');setAnswer(null);setAsked(query);
    try{setAnswer(await load<LegalAnswer>('legal',query))}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  const report=answer?.report,choices=answer?.choices;
  return <section className="panel padded" style={{marginBottom:16}}>
    <h2><ShieldCheck size={21}/>Check a plot</h2>
    <p className="muted">Check a plot for restricted land, land acquisition and court cases before you list it.</p>
    <form onSubmit={e=>{const f=formData(e);void check({state:f.state,village:String(f.village).trim(),survey:String(f.survey||'').trim(),rera:String(f.rera||'').trim()})}}>
      <div className="form-grid">
        <Field label="State" name="state" value="Andhra Pradesh" options={indianStates}/>
        <Field label="Revenue village" name="village" placeholder="e.g. Rayapudi" required minLength={3} maxLength={80}/>
        <Field label="Survey number" name="survey" placeholder="e.g. 123/2A" maxLength={40}/>
        <Field label="RERA number (optional)" name="rera" maxLength={120}/>
      </div>
      <button className="btn" disabled={busy} style={{marginTop:12}}>{busy?'Checking records…':'Check this plot'}</button>
    </form>
    {error&&<p className="error" role="alert">{error}</p>}
    {choices&&<div style={{marginTop:16}}><h3>{choices.length?'Choose the village':'Village not found'}</h3>{!choices.length&&<p className="muted">Check the spelling, or try the official revenue village name from the documents.</p>}
      <div className="row" style={{justifyContent:'flex-start',gap:8,flexWrap:'wrap'}}>{choices.map(c=><button key={c.lgd} type="button" className="btn light" disabled={busy} onClick={()=>void check({...asked,lgd:String(c.lgd)})}>{[c.name,c.mandal,c.district].filter(Boolean).join(', ')}</button>)}</div></div>}
    {report&&<div style={{marginTop:16}} aria-live="polite">
      <h3>{[report.survey&&'Survey no. '+report.survey,report.village,report.mandal,report.district,report.state].filter(Boolean).join(', ')}</h3>
      {legalSections(report).map(x=><Section key={x.key} section={x}/>)}
      <p className="muted"><small>{legalDisclaimer}</small></p>
      <p className="muted"><small>{report.source}{report.fetchedAt?' · '+report.fetchedAt.slice(0,10):''}</small></p>
    </div>}
  </section>;
}
