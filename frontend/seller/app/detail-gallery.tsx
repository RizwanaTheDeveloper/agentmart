'use client';
import {useRef,useState} from 'react';
import {PropertyArt} from './ui';
import type {Item} from '../lib/model';

// The property's pictures as slides you swipe sideways, with the video (if any) as the last slide, like a card after the photos.
const videoSrc=(v:string)=>v.startsWith('agentmart-video:')?(process.env.NEXT_PUBLIC_BASE_PATH||'')+'/api/buyer/video?token='+encodeURIComponent(v.slice(16)):v;
export default function DetailGallery({p}:{p:Item}){
  const photos:string[]=Array.isArray(p.photos)&&p.photos.length?p.photos:p.photo?[p.photo]:[];
  const video:string=typeof p.video==='string'?p.video:'';
  const count=photos.length+(video?1:0);
  const [index,setIndex]=useState(0),track=useRef<HTMLDivElement>(null);
  if(!count)return <div className="detail-cover"><PropertyArt type={p.type}/></div>;
  const go=(i:number)=>track.current?.scrollTo({left:i*track.current.clientWidth,behavior:'smooth'});
  return <div className="detail-gallery" role="region" aria-roledescription="carousel" aria-label="Property photos and video">
    <div className="detail-slides" ref={track} onScroll={e=>{const el=e.currentTarget;setIndex(Math.round(el.scrollLeft/Math.max(el.clientWidth,1)))}}>
      {photos.map((src,i)=><div className="detail-slide" key={i} aria-label={`Photo ${i+1} of ${count}`}><img src={src} alt={`${p.title||'Property'} photo ${i+1}`} loading={i?'lazy':'eager'}/></div>)}
      {video&&<div className="detail-slide" aria-label={`Video, ${count} of ${count}`}><video src={videoSrc(video)} controls playsInline preload="metadata"/></div>}
    </div>
    {count>1&&<><span className="detail-count" aria-live="polite">{index+1} / {count}{video&&index===count-1?' · Video':''}</span>
      <div className="detail-dots">{Array.from({length:count},(_,i)=><button key={i} type="button" className={i===index?'on':''} aria-label={`Show ${video&&i===count-1?'video':'photo '+(i+1)}`} onClick={()=>go(i)}/>)}</div></>}
  </div>;
}
