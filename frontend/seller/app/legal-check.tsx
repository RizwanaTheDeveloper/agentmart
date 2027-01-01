'use client';
// Research > Legal search: the same property records as the buyer's Legal tab, as tiles in two tabs, and court cases.
// It follows buyer/src/RecordServices.tsx, PlacePicker.tsx, CourtSearchCard.tsx and CaseStatusButtons.tsx: keep them alike.
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {ArrowLeft,Award,Banknote,BriefcaseBusiness,CircleUserRound,Clock,ExternalLink,FileText,Files,Hammer,House,ReceiptText,Search,ShieldCheck,TriangleAlert,type LucideIcon} from 'lucide-react';
import {courtCaseLines,courtCaseNote,courtCnr,courtHasNames,courtMatchLines,courtMatchTitle,courtNameNote,courtSearchKinds,type CourtCase,type CourtSearch,type CourtSearchKind} from '../../shared/court-case';
import {registerTool,type ToolParam} from '../../shared/register-tools';
import {indianStates} from '../../shared/states';

type Answer={data?:unknown;choices?:{param:string;label:string;options:{value:string;label:string}[]};fetchedAt?:string;source:string;locked?:{id:string;count:number}[]};

async function load<T>(path:string,query:Record<string,string>={}){
  const response=await fetch('/api/buyer/'+path+'?'+new URLSearchParams(query)),data=await response.json().catch(()=>({})) as T&{error?:string};
  if(!response.ok)throw Error(data.error||'Could not load this record. Try again later.');
  return data as T;
}
const runTool=(tool:string,query:Record<string,string>)=>load<Answer>('register/tool',{tool,...Object.fromEntries(Object.entries(query).filter(([,v])=>v.trim()).map(([k,v])=>[k,v.trim()]))});
const message=(e:unknown)=>e instanceof Error?e.message:'Could not load this record. Try again later.';
// Whether the server holds the key for these records.
function useEnabled(path:string){
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{load<{enabled:boolean}>(path).then(r=>setEnabled(r.enabled===true),()=>setEnabled(false))},[path]);
  return enabled;
}

type Tone='violet'|'pink'|'sky'|'orange'|'green';
type Tile={id:string;label:string;icon:LucideIcon;tone:Tone;help?:string;tool?:string;href?:string;fields?:string[];need?:string[];missing?:string;casesOnly?:boolean};
const noPlot='No plot with that survey number was found in this village. Check the village, district and number on the documents.';
const tabs:{name:string;tiles:Tile[]}[]=[
  {name:'Before selling',tiles:[
    {id:'plot-report',label:'Land record',icon:FileText,tone:'violet',tool:'plot-lookup',fields:['state','village','plot'],missing:noPlot},
    {id:'property-history',label:'Property history',icon:Clock,tone:'green',tool:'plot-lookup',fields:['state','village','plot'],missing:noPlot},
    {id:'court-cases',label:'Court cases',icon:BriefcaseBusiness,tone:'sky',tool:'village-plots',fields:['state','lgd','plot'],need:['plot'],casesOnly:true,missing:'No plot with that survey number in this village. Check the number on the documents, or try without the sub-division (123 instead of 123/2A).'},
    {id:'city-tax',label:'City property tax',icon:ReceiptText,tone:'orange',tool:'tax',fields:['id','state','village','city'],missing:'No property with that tax number. Only the towns India Property Register holds are covered: check the number on the latest tax receipt, and add the town.'},
    {id:'panchayat-tax',label:'Panchayat house tax',icon:House,tone:'pink',tool:'village-houses',fields:['state','lgd'],missing:'No gram panchayat house register is held for this village.'},
    {id:'disputed-land',label:'Disputed land',icon:Hammer,tone:'violet',tool:'village-cases',fields:['state','lgd'],missing:'No revenue-court cases are listed for this village.'},
    {id:'restricted-land',label:'Restricted land',icon:TriangleAlert,tone:'orange',tool:'village-layers',fields:['state','lgd'],missing:'No restricted land or planning records are held for this village.'},
    {id:'deeds',label:'Deeds and mortgages',icon:Files,tone:'sky',tool:'deed-lookup',fields:['state','office','no','year'],need:['office','no','year'],missing:'No deed with that number. Check the office, document number and year on the deed. Some offices are not covered yet.'},
    {id:'land-rates',label:'Land rates',icon:Banknote,tone:'green',tool:'village-rates',fields:['state','lgd'],missing:'No government land rates are held for this village.'},
  ]},
  {name:'After selling',tiles:[
    {id:'ec',label:'Encumbrance certificate',icon:ShieldCheck,tone:'violet',href:'https://registration.ec.ap.gov.in/ecSearch',help:'Search the EC free on the state registration website.'},
    {id:'rera-project',label:'RERA project',icon:Award,tone:'green',tool:'rera-project',help:'A project by its RERA number: status, units and cases against the builder.',missing:'No RERA project with that number in this state. Check the number on the RERA certificate.'},
    {id:'rera-agent',label:'RERA agent',icon:CircleUserRound,tone:'orange',tool:'rera-agents',fields:['state','reg_no'],need:['reg_no'],help:'Whether an agent is registered with RERA.',missing:'No agent with that number in this state. Ask the agent for the RERA certificate.'},
  ]},
];

export default function LegalSearch(){
  const [tab,setTab]=useState(0),[open,setOpen]=useState<Tile|null>(null),enabled=useEnabled('register/status');
  if(open)return <RecordPage key={open.id} tile={open} onBack={()=>setOpen(null)}/>;
  return <div className="legal">
    <section className="legal-card">
      <h2>Property records</h2>
      <div className="legal-tabs" role="tablist">{tabs.map((x,i)=><button key={x.name} type="button" role="tab" aria-selected={tab===i} onClick={()=>setTab(i)}>{x.name}</button>)}</div>
      {/* Record tools need the server's government-records key; without it only the official EC site is shown. */}
      <div className="legal-grid">{tabs[tab].tiles.filter(x=>x.href||enabled).map(x=>{
        const inside=<><span className={'legal-icon '+x.tone} aria-hidden="true"><x.icon size={26}/></span><span>{x.label}</span></>;
        return x.href?<a key={x.id} className="legal-tile" href={x.href} target="_blank" rel="noreferrer" title={x.help}>{inside}</a>
          :<button key={x.id} type="button" className="legal-tile" title={x.help} onClick={()=>setOpen(x)}>{inside}</button>;
      })}</div>
    </section>
    <CourtCaseCard/>
  </div>;
}

// A court case by its CNR number (eCourtsIndia).
function CourtCaseCard(){
  const enabled=useEnabled('court/status');
  const [cnr,setCnr]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[found,setFound]=useState<CourtCase|null>(null);
  if(!enabled)return null;
  async function check(event:FormEvent){
    event.preventDefault();
    const number=courtCnr(cnr);
    setFound(null);
    if(!number){setError('Enter the 16-character CNR number, such as APGN010001232024.');return}
    setBusy(true);setError('');
    try{setFound(await load<CourtCase>('court/case',{cnr:number}))}catch(e){setError(message(e))}finally{setBusy(false)}
  }
  return <section className="legal-card">
    <h2>Court case status</h2>
    <p className="legal-muted">Enter the CNR number printed on the case papers to see its status and hearing dates.</p>
    <form onSubmit={check}>
      <input aria-label="CNR number" value={cnr} onChange={e=>{setCnr(e.target.value);setFound(null);setError('')}} placeholder="APGN010001232024" maxLength={24} autoCapitalize="characters"/>
      <button className="legal-button" disabled={busy}><Search size={18} aria-hidden="true"/>{busy?'Checking records…':'Look up'}</button>
    </form>
    {error&&<p className="legal-error" role="alert">{error}</p>}
    {found&&<CaseDetails found={found}/>}
  </section>;
}

function CaseDetails({found}:{found:CourtCase}){
  return <div className="legal-lines" aria-live="polite">
    {courtCaseLines(found).map(([label,value])=><div className="legal-line" key={label}><span>{label}</span><b>{value}</b></div>)}
    {courtHasNames(found)&&<p className="legal-muted">{courtNameNote}</p>}
    {!!found.orderList?.length&&<h4>Orders</h4>}
    {found.orderList?.map((x,i)=><div className="legal-line" key={'o'+i}><span>{x.date||'—'}</span><b>{x.type}</b></div>)}
    {found.hearings.length>0&&<h4>Hearing history</h4>}
    {found.hearings.map((x,i)=><div className="legal-line" key={'h'+i}><span>{x.date}</span><b>{x.purpose||'—'}{x.note&&<small className="legal-muted"><br/>{x.note}</small>}</b></div>)}
    <p className="legal-muted">{courtCaseNote}</p>
  </div>;
}

// Court cases from one box: one case by its CNR number, or the cases of a party, advocate, judge, act or general text.
const kinds=[{value:'cnr',label:'CNR number',example:'APGN010001232024'},...courtSearchKinds] as const;
function CourtSearchCard(){
  const enabled=useEnabled('court/status');
  const [by,setBy]=useState<CourtSearchKind|'cnr'>('cnr'),[words,setWords]=useState(''),[state,setState]=useState('AP'),[cnr,setCnr]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[found,setFound]=useState<CourtSearch|null>(null);
  if(!enabled)return null;
  const clear=()=>{setFound(null);setError('');setCnr('')};
  async function search(event:FormEvent){
    event.preventDefault();
    if(by==='cnr'){
      const number=courtCnr(words);
      clear();
      if(number)setCnr(number);else setError('Enter the 16-character CNR number, such as APGN010001232024.');
      return;
    }
    if(words.trim().length<3){setError('Enter 3 to 80 letters to search for.');return}
    setBusy(true);clear();
    try{setFound(await load<CourtSearch>('court/search',{by,words:words.trim(),state}))}catch(e){setError(message(e))}finally{setBusy(false)}
  }
  const example=kinds.find(x=>x.value===by)!.example;
  return <section className="legal-card">
    <h2>Find cases</h2>
    <form onSubmit={search}>
      <select aria-label="Search by" value={by} onChange={e=>{setBy(e.target.value as CourtSearchKind|'cnr');setWords('');clear()}}>{kinds.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select>
      {by!=='cnr'&&<select aria-label="State" value={state} onChange={e=>{setState(e.target.value);clear()}}><option value="AP">Andhra Pradesh</option><option value="">All states</option></select>}
      <input aria-label={example} value={words} onChange={e=>{setWords(e.target.value);clear()}} placeholder={example} maxLength={80}/>
      <button className="legal-button" disabled={busy}><Search size={18} aria-hidden="true"/>{busy?'Checking records…':'Search'}</button>
    </form>
    {cnr&&<CaseStatus key={cnr} cnr={cnr}/>}
    {error&&<p className="legal-error" role="alert">{error}</p>}
    {found&&<>
      <p className="legal-muted">{found.cases.length?`Showing ${found.cases.length} of ${found.total}.`:'No case was found.'}</p>
      {!!found.cases.length&&by!=='act'&&<p className="legal-muted">A match can be another person with the same name. Check the case before relying on it.</p>}
      {found.cases.map(c=><div className="legal-entry" key={c.cnr}>
        {courtMatchTitle(c)&&<strong>{courtMatchTitle(c)}</strong>}
        <strong>{[c.type,c.status].filter(Boolean).join(' · ')}</strong>
        {courtMatchLines(c).map(([label,value])=><p className="legal-muted" key={label}>{label}: {value}</p>)}
        <CaseStatusButtons onTap cases={[c]}/>
      </div>)}
    </>}
  </section>;
}

// The listed cases that carry a CNR number, each with its latest status from eCourts. `onTap` waits for a tap before loading,
// for long lists, as each new lookup uses paid credit.
function CaseStatusButtons({cases,onTap}:{cases:unknown[];onTap?:boolean}){
  const enabled=useEnabled('court/status');
  const numbers=[...new Set(cases.map(x=>courtCnr(String((x as {cnr?:unknown}|null)?.cnr||''))).filter(Boolean))];
  if(!enabled)return null;
  return <>{numbers.map(cnr=><CaseStatus key={cnr} cnr={cnr} onTap={onTap}/>)}</>;
}
function CaseStatus({cnr,onTap}:{cnr:string;onTap?:boolean}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[found,setFound]=useState<CourtCase|null>(null),started=useRef(false);
  async function run(){
    setBusy(true);setError('');
    try{setFound(await load<CourtCase>('court/case',{cnr}))}catch(e){setError(message(e))}finally{setBusy(false)}
  }
  // Once per case, when it first shows, unless it waits for a tap. A failed lookup leaves the button, to try again.
  useEffect(()=>{if(onTap||started.current)return;started.current=true;void Promise.resolve().then(run)},[]); // eslint-disable-line react-hooks/exhaustive-deps
  if(found)return <><h4>{cnr}</h4><CaseDetails found={found}/></>;
  return <>
    <button type="button" className="legal-more" disabled={busy} onClick={()=>void run()}><BriefcaseBusiness size={15} aria-hidden="true"/>{busy?'Checking records…':'Latest status from eCourts'} · {cnr}</button>
    {error&&<p className="legal-error" role="alert">{error}</p>}
  </>;
}

// District, mandal and village lists, so a village is never confused with another of the same name.
type Place={lgd:number;name:string};
function PlacePicker({state,onChange}:{state:string;onChange:(village:{code:string;name:string}|null)=>void}){
  const [district,setDistrict]=useState(''),[mandal,setMandal]=useState(''),[village,setVillage]=useState('');
  const [lists,setLists]=useState<Record<string,Place[]>>({}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  // Kept under what was chosen above, so a late answer never fills the wrong list.
  async function list(key:string,tool:string,field:string,query:Record<string,string>){
    setBusy(true);setError('');
    try{
      const answer=await runTool(tool,{state,view:'places',...query});
      const places=[...((answer.data as Record<string,Place[]>|null)?.[field]||[])].sort((a,b)=>a.name.localeCompare(b.name));
      setLists(old=>({...old,[key]:places}));
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  useEffect(()=>{if(state)void Promise.resolve().then(()=>list('state:'+state,'districts','districts',{}))},[state]); // eslint-disable-line react-hooks/exhaustive-deps
  const select=(label:string,key:string,value:string,change:(v:string)=>void)=><label className="legal-field"><span>{label}</span>
    <select value={value} onChange={e=>change(e.target.value)}><option value="">{label}</option>{(lists[key]||[]).map(x=><option key={x.lgd} value={x.lgd}>{x.name}</option>)}</select></label>;
  return <>
    {select('District','state:'+state,district,v=>{setDistrict(v);setMandal('');setVillage('');onChange(null);if(v)void list('district:'+v,'tehsils','tehsils',{district_code:v})})}
    {select('Mandal','district:'+district,mandal,v=>{setMandal(v);setVillage('');onChange(null);if(v)void list('mandal:'+v,'tehsil-villages','villages',{tehsil_code:v})})}
    {select('Village','mandal:'+mandal,village,v=>{setVillage(v);const found=(lists['mandal:'+mandal]||[]).find(x=>String(x.lgd)===v);onChange(found?{code:v,name:found.name}:null)})}
    {busy&&<p className="legal-muted">Loading…</p>}
    {error&&<p className="legal-error" role="alert">{error}</p>}
  </>;
}

// One record tool on its own page: its fields, place choices when a name has several matches, and the answer.
function RecordPage({tile,onBack}:{tile:Tile;onBack:()=>void}){
  const tool=registerTool(tile.tool!)!;
  const params:ToolParam[]=(tile.fields?tile.fields.map(name=>tool.params.find(p=>p.name===name)!).filter(Boolean):tool.params).filter(p=>!['page','toggle'].includes(p.kind));
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(params.filter(p=>p.kind==='state').map(p=>[p.name,'Andhra Pradesh'])));
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[answer,setAnswer]=useState<Answer|null>(null);
  const [plot,setPlot]=useState<{busy:boolean;error?:string;answer?:Answer}|null>(null);
  // These pick the village from District, Mandal and Village lists.
  const picks=['plot-report','property-history','city-tax'].includes(tile.id)?'village':['court-cases','panchayat-tax','disputed-land','restricted-land'].includes(tile.id)?'lgd':'';
  function set(name:string,value:string){
    setValues(v=>Object.fromEntries(Object.entries({...v,[name]:value}).filter(([k])=>!k.endsWith('_code')||(k===picks+'_code'&&name!=='state')).filter(([k])=>!(picks&&name==='state'&&k===picks))));
    setAnswer(null);
  }
  async function full(id:string){
    if(plot?.busy)return;
    setPlot({busy:true});
    try{setPlot({busy:false,answer:await runTool('plot',{ipr_id:id,view:tile.id})})}catch(e){setPlot({busy:false,error:message(e)})}
  }
  // Opens one paid section of the property history without searching again.
  async function unlock(section:string){
    if(busy)return;
    setBusy(true);setError('');
    try{setAnswer(await runTool(tool.id,{...values,view:tile.id,unlock:section}))}catch(e){setError(message(e))}finally{setBusy(false)}
  }
  async function run(extra:Record<string,string>={}){
    if(busy)return;
    const missing=params.find(p=>(p.required||tile.need?.includes(p.name))&&!(values[p.name]||'').trim());
    if(missing){setError('Fill in: '+missing.label);return}
    const query={...values,...extra};
    // Listed answers (house registers, cases, agents) come in pages: the first page holds the entries.
    const paged:Record<string,string>=tool.params.some(p=>p.kind==='page')?{page:'1'}:{};
    setBusy(true);setError('');setAnswer(null);setPlot(null);setValues(query);
    try{
      const next=await runTool(tool.id,{...query,...paged,view:tile.id});
      setAnswer(next);
      // A plot search that names one plot goes straight to its record, but not the main survey number offered instead.
      const ids=tile.tool==='village-plots'&&!next.choices&&!(next.data as {note?:string}|null)?.note?plotIds(next.data):[];
      if(ids.length===1)void full(ids[0]);
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  const field=(p:ToolParam)=><label className="legal-field" key={p.name}><span>{p.label}{p.kind==='state'||p.required||tile.need?.includes(p.name)||/optional/i.test(p.label)?'':' (optional)'}</span>
    {p.kind==='state'?<select value={values[p.name]||''} onChange={e=>set(p.name,e.target.value)}>{indianStates.map(name=><option key={name} value={name}>{name}</option>)}</select>
      :<input value={values[p.name]||''} onChange={e=>set(p.name,e.target.value)} placeholder={p.example} inputMode={['number','year','pincode'].includes(p.kind)?'numeric':undefined}/>}</label>;
  const survey=(values.plot||'').split(/[/-]/)[0].trim(),none=!!answer&&empty(answer.data);
  let result:ReactNode=null;
  if(answer&&!answer.choices){
    if(none)result=<p className="legal-muted">{tile.missing||'No record was found.'}</p>;
    else if(tile.id==='property-history')result=<History data={answer.data} placed={!!(values.district||values.village_code)} locked={answer.locked} busy={busy} onUnlock={id=>void unlock(id)}/>;
    else result=<Readout value={answer.data} depth={0} onPlot={tile.tool==='village-plots'&&!(plot&&!plot.error&&plotIds(answer.data).length===1)?id=>void full(id):undefined} plotLabel={tile.casesOnly?'See court cases':undefined}/>;
  }
  return <div className="legal">
    <header className={'legal-band '+tile.tone}>
      <button type="button" aria-label="Back" onClick={onBack}><ArrowLeft size={20}/></button>
      <span aria-hidden="true"><tile.icon size={24}/></span>
      <div><h2>{tile.label}</h2>{tile.help&&<p>{tile.help}</p>}</div>
    </header>
    {tile.id==='court-cases'&&<CourtSearchCard/>}
    <form className={'legal-card '+tile.tone} onSubmit={e=>{e.preventDefault();void run()}}>
      <h3>Enter the details</h3>
      {params.map(p=>p.name!==picks?field(p):<div className="legal-picks" key={p.name}>
        {tile.id==='city-tax'&&<p className="legal-muted">Pick a village only for a gram panchayat house. Leave these empty for a town property.</p>}
        {/* The tax lookup takes the village's code as its value; the other lookups take the name with the code beside it. */}
        <PlacePicker key={values.state} state={values.state||''} onChange={v=>{setValues(old=>tile.id==='city-tax'?{...old,village:v?.code||''}:{...old,[picks]:v?.name||'',[picks+'_code']:v?.code||''});setAnswer(null);setError('')}}/>
      </div>)}
      <button className="legal-button" disabled={busy}><Search size={18} aria-hidden="true"/>{busy?'Checking records…':'Look up'}</button>
      {error&&<p className="legal-error" role="alert">{error}</p>}
    </form>
    {answer?.choices&&<section className="legal-card">
      <h3>{answer.choices.label}</h3>
      {answer.choices.options.length?answer.choices.options.map(o=><button key={o.value} type="button" className="legal-choice" disabled={busy} onClick={()=>void run({[answer.choices!.param+'_code']:o.value})}>{o.label}</button>)
        :<p className="legal-muted">Nothing matched. Check the spelling, or try the official name from the documents.</p>}
    </section>}
    {answer&&!answer.choices&&<section className="legal-card" aria-live="polite">
      <h3>Result</h3>
      {/* A sub-division often has no record of its own: the main survey number is offered, and opens only when tapped. */}
      {tile.id==='plot-report'&&none&&/\d\s*[/-]/.test(values.plot||'')&&<button type="button" className="legal-more" disabled={busy} onClick={()=>void run({plot:survey})}><Search size={15} aria-hidden="true"/>Look up the main survey number {survey}</button>}
      {result}
      {plot&&<>
        <h4>{tile.casesOnly?'Court cases':'Full land record'}</h4>
        {plot.busy?<p className="legal-muted">Checking records…</p>:plot.error?<p className="legal-error" role="alert">{plot.error}</p>:empty(plot.answer?.data)?<p className="legal-muted">No record was found.</p>:tile.casesOnly?<PlotCases data={plot.answer!.data}/>:<Readout value={plot.answer!.data} depth={0}/>}
      </>}
      <p className="legal-muted">{answer.source}{answer.fetchedAt?' · '+answer.fetchedAt.slice(0,10):''}</p>
    </section>}
  </div>;
}

// The answers are plain government records of many shapes: shown as labelled lines, lists as small cards.
const hidden=/^(geometry|geojson|polygon|coordinates|bbox|centroid|_|raw|meta|api|slug|ipr_id|source_id|state_lgd|lgd|page|page_size|has_more|answer_part|docs|owner_url|id)$/i;
const heading=(key:string)=>{const words=key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').trim();return words.charAt(0).toUpperCase()+words.slice(1)};
const empty=(v:unknown):boolean=>v==null||v===''||(Array.isArray(v)&&(!v.length||v.every(empty)))||(typeof v==='object'&&!Array.isArray(v)&&Object.entries(v as object).every(([k,x])=>hidden.test(k)||empty(x)));
// Links to the record provider's own website are left out: the records are read here.
const registerPage=(key:string,v:unknown)=>typeof v==='string'&&(/^https?:\/\/(www\.)?indiapropertyregister\.com/i.test(v)||(/^(url|page|link)$/i.test(key)&&v.startsWith('/')));
const plain=(v:unknown)=>typeof v==='boolean'?(v?'Yes':'No'):typeof v==='number'?v.toLocaleString('en-IN'):String(v);
// Years and document, plot or PIN numbers are names, not amounts: they are written without commas.
const labelled=(key:string,v:unknown)=>/year|(^|_)no$|number$|pin|code/i.test(key)?String(v):plain(v);
const plotIds=(data:unknown):string[]=>{
  const d=data as {matches?:unknown;plots?:unknown}|null,list=Array.isArray(data)?data:d?.matches??d?.plots;
  return Array.isArray(list)?list.map(x=>(x as {ipr_id?:unknown})?.ipr_id).filter((x):x is string=>typeof x==='string'):[];
};

function Readout({value,depth,onPlot,plotLabel}:{value:unknown;depth:number;onPlot?:(id:string)=>void;plotLabel?:string}){
  if(empty(value))return null;
  if(Array.isArray(value)){
    const shown=value.filter(x=>!empty(x)).slice(0,25);
    if(shown.every(x=>typeof x!=='object'))return <p className="legal-muted">{shown.map(plain).join(', ')}</p>;
    return <div className="legal-lines">
      {shown.map((x,i)=><div className="legal-entry" key={i}><Readout value={x} depth={depth+1} onPlot={onPlot} plotLabel={plotLabel}/></div>)}
      {value.length>shown.length&&<p className="legal-muted">Showing {shown.length} of {value.length}.</p>}
    </div>;
  }
  if(typeof value!=='object')return <p className="legal-muted">{plain(value)}</p>;
  const record=value as Record<string,unknown>,entries=Object.entries(record).filter(([k,v])=>!hidden.test(k)&&!empty(v)&&!registerPage(k,v));
  const plotId=onPlot&&typeof record.ipr_id==='string'?record.ipr_id:'';
  return <div className="legal-lines">{entries.map(([k,v])=>{
    if(typeof v==='string'&&/^https:\/\//.test(v))return <a key={k} className="legal-link" href={v} target="_blank" rel="noreferrer">{heading(k)}<ExternalLink size={13} aria-hidden="true"/></a>;
    if(typeof v!=='object')return <div key={k} className="legal-line"><span>{heading(k)}</span><b>{labelled(k,v)}</b></div>;
    if(depth>=3)return null;
    return <div key={k}><h4>{heading(k)}</h4><Readout value={v} depth={depth+1} onPlot={onPlot} plotLabel={plotLabel}/></div>;
  })}{plotId&&<button type="button" className="legal-more" onClick={()=>onPlot!(plotId)}><FileText size={15} aria-hidden="true"/>{plotLabel||'See the full land record: deeds, loans and cases'}</button>}</div>;
}

// The history of one plot: where it is, then each kind of record that is listed. It is not an EC.
function History({data,placed,locked,busy,onUnlock}:{data:unknown;placed:boolean;locked?:{id:string;count:number}[];busy:boolean;onUnlock:(id:string)=>void}){
  const record=(data||{}) as Record<string,unknown>;
  const village=(record.resolved_village||{}) as {name?:unknown;tehsil?:unknown;district?:{name?:unknown}};
  const place=[village.name,village.tehsil,village.district?.name].filter(x=>typeof x==='string'&&x).join(', ');
  const sections:[string,unknown,string?][]=[['Loans and mortgages',record.charges],['Land record changes',record.mutations],['Deeds',record.deeds,'deeds'],['Restricted land',record.restricted_land,'restricted']];
  const paid:Record<string,string>={deeds:'Deeds',restricted:'Restricted land'};
  return <div className="legal-lines">
    {place&&<h4>Village checked: {place}</h4>}
    {!placed&&Array.isArray(record.other_villages)&&record.other_villages.length>0&&<p className="legal-muted">Other villages share this name. If this is the wrong one, add the district and look up again.</p>}
    <Readout depth={0} value={{plot_no:record.plot_no,area_sqm:record.area_sqm,land_class:record.land_class}}/>
    {sections.filter(([,value,id])=>!empty(value)&&!locked?.some(x=>x.id===id)).map(([title,value])=><div key={title}><h4>{title}</h4><Readout value={value} depth={1}/></div>)}
    {(locked||[]).filter(x=>x.id!=='cases').map(x=><button key={x.id} type="button" className="legal-more" disabled={busy} onClick={()=>onUnlock(x.id)}>View {paid[x.id]} ({x.count})</button>)}
  </div>;
}

// Only the court cases of a plot record. Case titles are left out, since they name the parties.
function PlotCases({data}:{data:unknown}){
  const record=(data||{}) as {court_cases?:unknown;revenue_court_cases?:unknown;court_cases_status?:{checking?:boolean}};
  const cases=[record.court_cases,record.revenue_court_cases].flatMap(x=>Array.isArray(x)?x as Record<string,unknown>[]:[]);
  if(!cases.length)return <p className="legal-muted">{record.court_cases_status?.checking?'Court cases for this village are still being checked. Try again tomorrow.':'No court case is linked to this plot in this service.'}</p>;
  return <><Readout depth={0} value={cases.map(({court,status,case_no,cnr,filed_on,next_hearing,hearing_on})=>({court,status,case_no,cnr,filed_on,next_hearing:next_hearing||hearing_on}))}/><CaseStatusButtons onTap cases={cases}/></>;
}
