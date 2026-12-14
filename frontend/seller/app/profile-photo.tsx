'use client';
/* eslint-disable @next/next/no-img-element -- the photo is a small data URL kept in this browser, so there is nothing for next/image to optimize. */
import {useEffect,useRef,useState} from 'react';
import {Camera} from 'lucide-react';

// The seller's profile picture. It is kept in this browser, for this account: the chosen photo is cropped square and shrunk to a small avatar
// first, so it stays light to store, and every place that shows the avatar updates at once.
const storageKey=(userId:string)=>'agentmart-seller-photo-v1:'+userId;
const photos:Record<string,string>={};
const loaded=new Set<string>();
const listeners=new Set<()=>void>();
const publish=()=>listeners.forEach(listener=>listener());
const AVATAR_SIZE=256;

async function shrink(file:File):Promise<string>{
  if(!file.type.startsWith('image/'))throw Error('Choose an image file (JPG, PNG or WebP).');
  if(file.size>15*1024*1024)throw Error('Choose a photo smaller than 15 MB.');
  let bitmap:ImageBitmap;
  try{bitmap=await createImageBitmap(file)}catch{throw Error('Could not read that photo. Try another one.')}
  const side=Math.min(bitmap.width,bitmap.height),canvas=document.createElement('canvas');
  canvas.width=canvas.height=AVATAR_SIZE;
  const context=canvas.getContext('2d');
  if(!context)throw Error('Could not prepare the photo in this browser.');
  context.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,AVATAR_SIZE,AVATAR_SIZE);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg',0.8);
}

function usePhoto(userId?:string){
  const [,bump]=useState(0);
  useEffect(()=>{const listener=()=>bump(n=>n+1);listeners.add(listener);return()=>{listeners.delete(listener)}},[]);
  useEffect(()=>{
    if(!userId||loaded.has(userId))return;
    try{const value=window.localStorage.getItem(storageKey(userId));if(value)photos[userId]=value}catch{/* A private window may block storage; the initial is shown instead. */}
    loaded.add(userId);publish();
  },[userId]);
  return userId?photos[userId]||'':'';
}

// Just the picture, or the first initial. Used inside the small round avatars (top bar, menu).
export function PhotoFace({userId,name}:{userId?:string;name?:string}){
  const photo=usePhoto(userId);
  return photo?<img className="avatar-photo" src={photo} alt="Your profile photo"/>:<>{(name||'S').slice(0,1).toUpperCase()}</>;
}

// The large avatar on the Profile page: click it to choose a photo, with a camera badge and a Remove link.
export function EditableAvatar({userId,name,size,withButton}:{userId?:string;name?:string;size?:number;withButton?:boolean}){
  const photo=usePhoto(userId),input=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function choose(file?:File){
    if(!file||!userId)return;
    setBusy(true);setError('');
    try{
      const uri=await shrink(file);
      window.localStorage.setItem(storageKey(userId),uri);
      photos[userId]=uri;publish();
    }catch(e){setError((e as Error).message||'Could not use that photo. Try another one.')}
    finally{setBusy(false);if(input.current)input.current.value=''}
  }
  function remove(){
    if(!userId)return;
    delete photos[userId];publish();
    try{window.localStorage.removeItem(storageKey(userId))}catch{/* Nothing stored to clear. */}
  }
  return <div className="avatar-edit">
    <button type="button" className="avatar avatar-edit-button" style={size?{width:size,height:size,fontSize:size*0.4}:undefined} disabled={!userId||busy} aria-label={photo?'Change profile photo':'Add a profile photo'} onClick={()=>input.current?.click()}>
      {photo?<img className="avatar-photo" src={photo} alt="Your profile photo"/>:(name||'S').slice(0,1).toUpperCase()}
      <span className="avatar-camera" aria-hidden="true"><Camera size={13}/></span>
    </button>
    <input ref={input} type="file" accept="image/*" hidden onChange={e=>void choose(e.target.files?.[0])}/>
    {withButton&&<button type="button" className="avatar-action" disabled={!userId||busy} onClick={()=>input.current?.click()}><Camera size={15}/>{photo?'Change photo':'Add photo'}</button>}
    {busy&&<small className="muted">Saving…</small>}
    {photo&&!busy&&<button type="button" className="avatar-remove" onClick={remove}>Remove</button>}
    {error&&<small className="error" role="alert">{error}</small>}
  </div>;
}
