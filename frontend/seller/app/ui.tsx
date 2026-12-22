'use client';
import {dateLocale} from '../lib/seller-preferences';
import {useEffect,useRef,useState, type ReactNode} from 'react';
import {X,MapPin,Building2,Eye,Play,MessageCircle,Bookmark} from 'lucide-react';
import {money,type Item} from '../lib/model';
export function SummaryCard({value,label,icon,note,onClick}:{value:ReactNode;label:ReactNode;icon:ReactNode;note?:string;onClick?:()=>void}) {
  const content = <><span className="metric-icon" aria-hidden="true">{icon}</span><strong>{value}</strong><span className="metric-copy"><span className="metric-label">{label}</span>{note&&<small>{note}</small>}</span></>;
  return onClick ? <button type="button" className="metric" onClick={onClick}>{content}</button> : <div className="metric">{content}</div>;
}
export function Badge({children,tone='gray'}:{children:ReactNode;tone?:string}){return <span className={'badge '+tone}>{children}</span>}
export function Field({label,name,value='',type='text',options,required=false,span=false,...rest}:any){return <label className={'field '+(span?'span2':'')}><span>{label}{required&&<b className="req" aria-hidden="true"> *</b>}</span>{options?<select name={name} defaultValue={value??''} required={required} {...rest}>{options.map((v:any)=>typeof v==='string'?<option key={v} value={v}>{v||'Unassigned'}</option>:<option key={v.value} value={v.value}>{v.label}</option>)}</select>:type==='textarea'?<textarea name={name} defaultValue={value??''} rows={4} required={required} {...rest}/>:<input name={name} defaultValue={value??''} type={type} required={required} {...rest}/>}</label>}
export function Modal({title,children,onClose,wide=false,center=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean;center?:boolean}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;d?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old}},[]);return <dialog ref={ref} className={'modal '+(wide?'wide':'')+(center?' center':'')} onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose()}}><header><div><small>SELLER STUDIO</small><h2>{title}</h2></div><button type="button" className="icon-btn" aria-label="Close dialog" onClick={onClose}><X size={22}/></button></header><div className="modal-body">{children}</div></dialog>}
export function Empty({title,description,action}:{title:string;description:string;action?:ReactNode}){return <div className="empty"><span><Building2 size={30}/></span><h3>{title}</h3><p>{description}</p>{action}</div>}
export function PropertyArt({type='Plot',variant=0}:{type?:string;variant?:number}){const colors=[['#dce1e6','#7e8b99','#b0bccb'],['#e9e4db','#ab9277','#d7c8ac'],['#dfe8ed','#8777A4','#CFC7DD'],['#e7e2ec','#95859d','#ccc3d3']][variant%4];return <svg className="property-art" viewBox="0 0 600 320" role="img" aria-label={type+' illustration, not a property photo'}><defs><linearGradient id={'sky'+variant} x2="0" y2="1"><stop stopColor={colors[0]}/><stop offset="1" stopColor="#F4EBFA"/></linearGradient></defs><rect width="600" height="320" fill={'url(#sky'+variant+')'}/><circle cx="480" cy="65" r="33" fill="#fff" opacity=".65"/><path d="M0 225Q150 160 300 215T600 195V320H0" fill={colors[2]}/><path d="M0 265Q180 220 340 270T600 245V320H0" fill={colors[1]} opacity=".5"/>{type==='Plot'||type==='Farm land'?<><path d="m110 220 205-95 192 96-205 102Z" fill="#e0e7ef" stroke="#fff" strokeWidth="4"/><path d="m135 220 180-82 165 83-177 88Z" fill={colors[1]} stroke="#fff" strokeWidth="3" strokeDasharray="10 7"/><path d="m303 149 2 144M165 207l174 88" stroke="#d7dee7" strokeWidth="3"/><path d="m75 244 221 106M330 111l226 111" stroke="#fff" strokeWidth="14"/><g fill="#434f5c"><circle cx="110" cy="132" r="25"/><circle cx="525" cy="205" r="28"/></g><path d="M110 147v55m415 20v40" stroke="#4d545c" strokeWidth="7"/><path d="M292 181v-48" stroke="#24303d" strokeWidth="4"/><circle cx="292" cy="125" r="14" fill="#ec916f"/></>:<><path d="m180 237 0-139 128-46 139 63v143l-128 47Z" fill="#f7f4eb"/><path d="m308 52 139 63v143l-128 47-11-14Z" fill={colors[1]}/><path d="m169 99 140-56 150 66-11 17-140-56-129 48Z" fill="#263649"/>{[0,1,2,3].map(row=>[0,1,2,3].map(col=><path key={row+'-'+col} d={`m${197+col*25} ${119+row*31-col*9} 14-5v21l-14 5Z`} fill="#97a2af"/>))}{[0,1,2].map(row=>[0,1,2].map(col=><path key={row+'r'+col} d={`m${334+col*32} ${100+row*43+col*14} 19 8v25l-19-8Z`} fill="#dadee3"/>))}<path d="m263 232 25-9v60l-25-6Z" fill="#dd9e77"/><circle cx="475" cy="220" r="34" fill="#718091"/><path d="M475 241v47" stroke="#4a5562" strokeWidth="7"/><path d="m138 260 182 62 150-57" fill="none" stroke="#fff" strokeWidth="4"/></>}<text x="22" y="298" fill="#37424e" fontSize="12" letterSpacing="2">PROPERTY ILLUSTRATION</text></svg>}
// The card's picture. A listing with several photos, or a video, becomes a strip you swipe sideways (the video is the last slide,
// shown muted without controls; tapping any slide opens the details). One picture or none stays a single tappable cover.
const cardVideo=(v:string)=>v.startsWith('agentmart-video:')?'/api/buyer/video?token='+encodeURIComponent(v.slice(16)):v;
function CardCover({p,index,onOpen}:{p:Item;index:number;onOpen:()=>void}){
  const photos:string[]=Array.isArray(p.photos)&&p.photos.length?p.photos:p.photo?[p.photo]:[];
  const video:string=typeof p.video==='string'?p.video:'';
  const count=photos.length+(video?1:0),[at,setAt]=useState(0),track=useRef<HTMLDivElement>(null);
  const badge=<span className="cover-badge">{p.sample?'Sample · ':''}{p.published?'Published':'Private draft'}</span>;
  if(count<2)return <button className="cover" onClick={onOpen} aria-label={'View '+p.title}>{photos[0]?<img src={photos[0]} alt={p.title}/>:video?<video src={cardVideo(video)} muted playsInline preload="metadata"/>:<PropertyArt type={p.type} variant={index}/>}{badge}</button>;
  const key=(e:{key:string})=>e.key==='Enter'||e.key===' ';
  return <div className="cover cover-slider" role="region" aria-roledescription="carousel" aria-label={p.title+' photos'}>
    <div className="cover-track" ref={track} onScroll={e=>{const el=e.currentTarget;setAt(Math.round(el.scrollLeft/Math.max(el.clientWidth,1)))}}>
      {photos.map((src,i)=><div className="cover-slide" key={i} role="button" tabIndex={i===at?0:-1} aria-label={'View '+p.title+', photo '+(i+1)+' of '+count} onClick={onOpen} onKeyDown={e=>{if(key(e)){e.preventDefault();onOpen()}}}><img src={src} alt="" loading={i?'lazy':'eager'} draggable={false}/></div>)}
      {video&&<div className="cover-slide" role="button" tabIndex={at===count-1?0:-1} aria-label={'View '+p.title+', video'} onClick={onOpen} onKeyDown={e=>{if(key(e)){e.preventDefault();onOpen()}}}><video src={cardVideo(video)} muted playsInline preload="metadata"/><span className="cover-play" aria-hidden><Play size={20}/></span></div>}
    </div>
    {badge}<span className="cover-count" aria-live="polite">{at+1}/{count}</span>
    <div className="cover-dots" aria-hidden>{Array.from({length:count},(_,i)=><span key={i} className={i===at?'on':''}/>)}</div>
  </div>;
}
export type CardStats={views:number;newViews:number;enquiries:number;newEnquiries:number;saves?:number};
export function PropertyCard({p,index=0,onOpen,stats}:{p:Item;index?:number;onOpen:()=>void;stats?:CardStats}){return <article className="property-card card-clickable" onClick={e=>{if(!(e.target as HTMLElement).closest('button,a,input,select,textarea,label'))onOpen()}}><CardCover p={p} index={index} onOpen={onOpen}/><div className="property-content"><div className="row"><small className="eyebrow">{p.type} <span> / </span> {p.purpose}</small><button className="icon-btn" aria-label={'Open '+p.title} onClick={onOpen}><Eye size={18}/></button></div><button className="card-title" onClick={onOpen}>{p.title}</button><p className="location"><MapPin size={14}/>{p.village}, {p.city}</p><div className="property-facts"><span>{Number(p.area).toLocaleString('en-IN')} {p.unit}</span><span>{p.bhk?p.bhk+' BHK':p.facing||p.status}</span></div>{stats&&p.published&&<div className="card-stats" aria-label={`${stats.views} views, ${stats.enquiries} enquiries${stats.saves!==undefined?`, ${stats.saves} saves`:''}`}><span title="Times buyers opened this property"><Eye size={14}/>{stats.views.toLocaleString('en-IN')}<span className="stat-word"> {stats.views===1?'view':'views'}</span>{stats.newViews>0&&<b className="stat-new">+{stats.newViews} new</b>}</span><span title="Enquiries received from buyers"><MessageCircle size={14}/>{stats.enquiries.toLocaleString('en-IN')}<span className="stat-word stat-hide"> {stats.enquiries===1?'enquiry':'enquiries'}</span>{stats.newEnquiries>0&&<b className="stat-new">{stats.newEnquiries} new</b>}</span>{stats.saves!==undefined&&<span title="Buyers who have this property saved"><Bookmark size={14}/>{stats.saves.toLocaleString('en-IN')}<span className="stat-word"> {stats.saves===1?'save':'saves'}</span></span>}</div>}<div className="row card-bottom"><strong>{money(p.price)}{p.purpose==='Rent'&&<small> / month</small>}</strong><Badge tone={p.status==='Available'?'green':'gray'}>{p.status}</Badge></div></div></article>}
export function formData(event:any){event.preventDefault();return Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>}
export function localTime(iso?:string){return iso?new Date(new Date(iso).getTime()-new Date(iso).getTimezoneOffset()*60000).toISOString().slice(0,16):''}
export function formatDate(iso?:string){return iso?new Date(iso).toLocaleString(dateLocale(),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Not scheduled'}

// navigator.clipboard only exists on secure (https) pages. On plain http, such as a LAN address during testing,
// fall back to a hidden text box so copying still works instead of throwing.
export function copyText(text:string):Promise<void>{
  if(typeof navigator!=='undefined'&&navigator.clipboard?.writeText)return navigator.clipboard.writeText(text);
  return new Promise((resolve,reject)=>{
    try{
      const box=document.createElement('textarea');box.value=text;box.setAttribute('readonly','');
      box.style.cssText='position:fixed;top:0;left:0;opacity:0;font-size:16px';
      document.body.appendChild(box);box.focus();box.select();box.setSelectionRange(0,text.length);
      const ok=document.execCommand('copy');document.body.removeChild(box);
      ok?resolve():reject(new Error('Copy failed'));
    }catch(e){reject(e)}
  });
}
