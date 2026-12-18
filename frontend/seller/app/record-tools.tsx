'use client';
// Every India Property Register tool (frontend/shared/register-tools.ts), on the Research page. The server checks each value, finds place
// codes from names, keeps paid answers and removes people's names; this page draws whatever comes back as fields, tables and outlines.
import {useState,type FormEvent} from 'react';
import {Database,ExternalLink} from 'lucide-react';
import {registerToolGroups,registerTool,registerTools,type RegisterTool,type ToolParam} from '../../shared/register-tools';
import {viewBlocks,viewMapPaths,viewNextPart,type ViewBlock,type ViewCell} from '../../shared/register-view';
import {indianStates} from '../../shared/states';

type Choices={param:string;label:string;options:{value:string;label:string}[]};
type Answer={tool:string;data?:unknown;choices?:Choices;fetchedAt?:string;source:string};
const disclaimer='Records come from India Property Register, an independent service, as last read from government sources. They are not proof of title or certified copies. Names of people are not shown.';
const numeric:ToolParam['kind'][]=['number','year','page','pincode','lat','lon'];

function Cell({value,onPlot}:{value:ViewCell;onPlot:(id:string)=>void}){
  if(value.url)return <a href={value.url} target="_blank" rel="noreferrer">{value.text} <ExternalLink size={12}/></a>;
  if(value.plot)return <button type="button" className="text-btn" onClick={()=>onPlot(value.plot!)}>{value.text}</button>;
  return <>{value.text}</>;
}

function MapBlock({block}:{block:Extract<ViewBlock,{kind:'map'}>}){
  const {paths,dots}=viewMapPaths(block,640,360);
  return <figure style={{margin:'12px 0'}}>
    <svg viewBox="0 0 640 360" role="img" aria-label={`Map of ${block.count} outlines`} style={{width:'100%',maxWidth:640,background:'var(--rd-sage,#F4EBFA)',borderRadius:12,border:'1px solid var(--rd-line,#EDE3F1)'}}>
      {paths.map((d,i)=><path key={i} d={d} fill="rgba(101,52,220,.12)" stroke="#6534DC" strokeWidth={1}/>)}
      {dots.map(([x,y],i)=><circle key={'p'+i} cx={x} cy={y} r={4} fill="#C923C3"/>)}
    </svg>
    <figcaption className="muted"><small>{block.count} {block.count===1?'outline':'outlines'} drawn from the record</small></figcaption>
  </figure>;
}

function Blocks({blocks,onPlot}:{blocks:ViewBlock[];onPlot:(id:string)=>void}){
  return <>{blocks.map((b,i)=>b.kind==='map'?<MapBlock key={i} block={b}/>:b.kind==='fields'?<div key={i} style={{marginTop:14}}>
      <h3 style={{fontSize:'1rem',margin:'0 0 6px'}}>{b.title}</h3>
      <dl style={{display:'grid',gridTemplateColumns:'minmax(0,12em) minmax(0,1fr)',gap:'4px 14px',margin:0}}>{b.rows.map((r,j)=><div key={j} style={{display:'contents'}}><dt className="muted">{r.label}</dt><dd style={{margin:0,overflowWrap:'anywhere'}}><Cell value={r.value} onPlot={onPlot}/></dd></div>)}</dl>
    </div>:<div key={i} style={{marginTop:14}}>
      <h3 style={{fontSize:'1rem',margin:'0 0 6px'}}>{b.title} <span className="muted" style={{fontWeight:400}}>({b.rows.length+b.more})</span></h3>
      <div className="table-wrap" style={{overflowX:'auto'}}><table><thead><tr>{b.columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
        <tbody>{b.rows.map((r,j)=><tr key={j}>{r.map((c,k)=><td key={k} style={{overflowWrap:'anywhere'}}><Cell value={c} onPlot={onPlot}/></td>)}</tr>)}</tbody></table></div>
      {b.more>0&&<p className="muted"><small>{b.more} more not shown. Narrow the search or use the next page.</small></p>}
    </div>)}</>;
}

export default function RecordTools(){
  const [toolId,setToolId]=useState('rera-projects'),[values,setValues]=useState<Record<string,string>>({state:'Andhra Pradesh'});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[answer,setAnswer]=useState<Answer|null>(null),[asked,setAsked]=useState<Record<string,string>>({});
  const tool=registerTool(toolId) as RegisterTool;
  const set=(name:string,value:string)=>setValues(v=>({...v,[name]:value}));

  async function run(id:string,query:Record<string,string>){
    setBusy(true);setError('');setAnswer(null);setAsked(query);
    try{
      const params=new URLSearchParams({tool:id});
      for(const [k,v] of Object.entries(query))if(v.trim())params.set(k,v.trim());
      const response=await fetch('/api/buyer/register/tool?'+params),data=await response.json() as Answer&{error?:string};
      if(!response.ok)throw Error(data.error||'Could not load this record. Try again later.');
      setAnswer(data);
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  function submit(e:FormEvent){e.preventDefault();const q:Record<string,string>={};for(const p of tool.params){const v=values[p.name]??'';if(v)q[p.name]=v}void run(toolId,q)}
  function choose(id:string){setToolId(id);setAnswer(null);setError('')}
  function openPlot(id:string){choose('plot');setValues(v=>({...v,ipr_id:id}));void run('plot',{ipr_id:id})}
  const page=Number(asked.page||1),hasPage=tool.params.some(p=>p.kind==='page'),part=answer?.data!==undefined?viewNextPart(answer.data):undefined;
  const blocks=answer?.data!==undefined&&answer.data!==null?viewBlocks(answer.data,tool.label):[];

  return <section className="panel padded" style={{marginBottom:16}}>
    <h2><Database size={21}/>All government records</h2>
    <p className="muted">Every record India Property Register offers: places, plots, rates, plans, city property, RERA, deeds, court cases, auctions and allotments. Each new answer costs ₹0.40 and is kept, so asking again is free.</p>
    <label className="field">What to look up
      <select value={toolId} onChange={e=>choose(e.target.value)} disabled={busy}>
        {registerToolGroups.map(g=><optgroup key={g} label={g}>{registerTools.filter(x=>x.group===g).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>)}
      </select>
    </label>
    <p className="muted" style={{marginTop:6}}>{tool.help}{tool.seller?' Free; for owners and managers.':''}</p>
    <form onSubmit={submit}>
      <div className="form-grid">{tool.params.map(p=>p.kind==='toggle'
        ?<label key={toolId+p.name} className="check"><input type="checkbox" checked={/^1|true$/.test(values[p.name]||'')} onChange={e=>set(p.name,e.target.checked?'1':'')}/><span>{p.label}</span></label>
        :<label key={toolId+p.name} className="field">{p.label}{p.required?' *':''}
          {p.kind==='state'?<select value={values[p.name]??(p.required?'Andhra Pradesh':'')} onChange={e=>set(p.name,e.target.value)}>{!p.required&&<option value="">All states</option>}{indianStates.map(s=><option key={s}>{s}</option>)}</select>
          :p.kind==='select'?<select value={values[p.name]||''} onChange={e=>set(p.name,e.target.value)}><option value="">Choose</option>{p.options!.map(o=><option key={o}>{o}</option>)}</select>
          :<input value={values[p.name]||''} onChange={e=>set(p.name,e.target.value)} placeholder={p.example} required={p.required} maxLength={p.name==='q'?300:120} inputMode={numeric.includes(p.kind)?'decimal':undefined}/>}
        </label>)}</div>
      <button className="btn" disabled={busy} style={{marginTop:12}}>{busy?'Looking up…':tool.post?'Send request':'Look up'}</button>
    </form>
    {error&&<p className="error" role="alert">{error}</p>}
    {answer?.choices&&<div style={{marginTop:16}}><h3>{answer.choices.options.length?`Choose the ${answer.choices.label.toLowerCase()}`:`${answer.choices.label} not found`}</h3>
      {!answer.choices.options.length&&<p className="muted">Check the spelling, or use the official name in English.</p>}
      <div className="row" style={{justifyContent:'flex-start',gap:8,flexWrap:'wrap'}}>{answer.choices.options.map(o=><button key={o.value} type="button" className="btn light" disabled={busy} onClick={()=>void run(toolId,{...asked,[answer.choices!.param+'_code']:o.value})}>{o.label}</button>)}</div></div>}
    {answer&&!answer.choices&&<div style={{marginTop:16}} aria-live="polite">
      {answer.data===null||answer.data===undefined?<p>No record was found.</p>:<Blocks blocks={blocks} onPlot={openPlot}/>}
      {(hasPage||part)&&<div className="row" style={{justifyContent:'flex-start',gap:8,marginTop:12}}>
        {hasPage&&page>1&&<button type="button" className="btn light" disabled={busy} onClick={()=>void run(toolId,{...asked,page:String(page-1)})}>Previous page</button>}
        {hasPage&&<button type="button" className="btn light" disabled={busy} onClick={()=>void run(toolId,{...asked,page:String(page+1)})}>Next page</button>}
        {part&&<button type="button" className="btn light" disabled={busy} onClick={()=>void run(toolId,{...asked,part:String(part)})}>Load the rest</button>}
      </div>}
      <p className="muted"><small>{disclaimer}</small></p>
      <p className="muted"><small>{answer.source}{answer.fetchedAt?' · '+answer.fetchedAt.slice(0,10):''}</small></p>
    </div>}
  </section>;
}
