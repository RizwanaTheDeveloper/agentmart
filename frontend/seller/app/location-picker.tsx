'use client';
import { ESRI_IMAGERY_TILE_TEMPLATE, OSM_TILE_TEMPLATE, PHOTON_SEARCH_URL } from '../lib/constants';
// Picks the property's location on a map while the listing form is filled: search a place or landmark, then click the map or
// drag the pin onto the property. Street map or satellite view (to find the plot itself). The pin fills the latitude and
// longitude boxes; the seller still confirms it before it is shown to buyers.
import {useCallback,useEffect,useRef,useState} from 'react';
import {Search} from 'lucide-react';
import {loadLeaflet} from './property-map';

// The few Leaflet calls used here (Leaflet is loaded from its CDN by property-map).
type LatLng={lat:number;lng:number};
type Layer={addTo(m:LMap):Layer};
type Marker=Layer&{setLatLng(at:LatLng):void;getLatLng():LatLng;on(event:'dragend',run:()=>void):void};
type LMap={setView(at:[number,number],zoom:number):LMap;getZoom():number;on(event:'click',run:(e:{latlng:LatLng})=>void):void;removeLayer(l:Layer):void;invalidateSize():void;remove():void};
type Leaflet={map(el:HTMLElement,options:object):LMap;tileLayer(url:string,options:object):Layer;marker(at:LatLng,options:object):Marker;latLng(lat:number,lng:number):LatLng};

type Hit={label:string;lat:number;lon:number};
type PhotonFeature={geometry?:{coordinates?:number[]};properties?:Record<string,string|undefined>};
// Photon (OpenStreetMap data) needs no key and no sign-in; the search is limited to India.
async function searchPlaces(q:string,signal:AbortSignal):Promise<Hit[]>{
  const response=await fetch(PHOTON_SEARCH_URL+'?'+new URLSearchParams({q,limit:'6',lang:'en',bbox:'68,6,98,37'}),{signal});
  if(!response.ok)throw Error('busy');
  const data:{features?:PhotonFeature[]}=await response.json();
  return (data.features||[]).map(f=>{const p=f.properties||{},[lon,lat]=f.geometry?.coordinates||[];
    return {lat:Number(lat),lon:Number(lon),label:[p.name,p.street,p.district||p.locality,p.city||p.county,p.state].filter((v,i,a)=>v&&a.indexOf(v)===i).join(', ')}})
    .filter(h=>Number.isFinite(h.lat)&&Number.isFinite(h.lon)&&h.label);
}

const valid=(lat:unknown,lon:unknown)=>lat!==''&&lon!==''&&lat!=null&&lon!=null&&Number.isFinite(Number(lat))&&Number.isFinite(Number(lon))&&Math.abs(Number(lat))<=85&&Math.abs(Number(lon))<=180;
const round=(v:number)=>Math.round(v*1e6)/1e6;

export default function LocationPicker({lat,lon,hint,onPick}:{lat:number|string;lon:number|string;hint:string;onPick:(lat:number,lon:number,source:string)=>void}){
  const box=useRef<HTMLDivElement>(null),map=useRef<LMap|null>(null),leaflet=useRef<Leaflet|null>(null),pin=useRef<Marker|null>(null);
  const layers=useRef<{street:Layer;sky:Layer}|null>(null),pick=useRef(onPick),start=useRef({lat,lon});
  const [error,setError]=useState(''),[query,setQuery]=useState(hint),[hits,setHits]=useState<Hit[]|null>(null),[busy,setBusy]=useState(false),[satellite,setSatellite]=useState(false);
  useEffect(()=>{pick.current=onPick},[onPick]);

  // Puts the pin at a point; a source means the seller moved it, so the boxes are filled.
  // Only refs inside, so one function serves every render.
  const place=useCallback((at:LatLng,source:string)=>{
    const L=leaflet.current,m=map.current;if(!L||!m)return;
    if(!pin.current){const marker=L.marker(at,{draggable:true,keyboard:true,title:'Property pin'});marker.addTo(m);marker.on('dragend',()=>{const p=marker.getLatLng();pick.current(round(p.lat),round(p.lng),'Map')});pin.current=marker}
    else pin.current.setLatLng(at);
    if(source)pick.current(round(at.lat),round(at.lng),source);
  },[]);

  // The map is made once; the pin follows the boxes when they are typed in.
  useEffect(()=>{let live=true;
    loadLeaflet().then((L:Leaflet)=>{if(!live||!box.current||map.current)return;
      const {lat,lon}=start.current,has=valid(lat,lon);
      const m=L.map(box.current,{scrollWheelZoom:true}).setView(has?[Number(lat),Number(lon)]:[17.4,79.5],has?17:6);
      const street=L.tileLayer(OSM_TILE_TEMPLATE,{maxZoom:19,updateWhenZooming:false,keepBuffer:4,attribution:'© OpenStreetMap contributors'}).addTo(m);
      const sky=L.tileLayer(ESRI_IMAGERY_TILE_TEMPLATE,{maxZoom:19,updateWhenZooming:false,keepBuffer:4,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'});
      leaflet.current=L;map.current=m;layers.current={street,sky};
      if(has)place(L.latLng(Number(lat),Number(lon)),'');
      m.on('click',e=>place(e.latlng,'Map'));
      // The form opens on another tab: the map measures itself again once it is shown.
      setTimeout(()=>m.invalidateSize(),50);
    }).catch(()=>setError('The map could not load. Check your connection, or type the coordinates below.'));
    return()=>{live=false;map.current?.remove();map.current=null;pin.current=null};
  },[place]);
  useEffect(()=>{const m=map.current,L=leaflet.current;if(!m||!L||!valid(lat,lon))return;const at:[number,number]=[Number(lat),Number(lon)];
    if(pin.current){const p=pin.current.getLatLng();if(Math.abs(p.lat-at[0])<1e-7&&Math.abs(p.lng-at[1])<1e-7)return}
    place(L.latLng(at[0],at[1]),'');m.setView(at,Math.max(m.getZoom(),16))},[lat,lon,place]);
  useEffect(()=>{const m=map.current,l=layers.current;if(!m||!l)return;if(satellite){m.removeLayer(l.street);l.sky.addTo(m)}else{m.removeLayer(l.sky);l.street.addTo(m)}},[satellite]);
  useEffect(()=>{const el=box.current;if(!el||typeof ResizeObserver==='undefined')return;const o=new ResizeObserver(()=>map.current?.invalidateSize());o.observe(el);return()=>o.disconnect()},[]);

  async function find(){const q=query.trim();if(q.length<3){setHits([]);return}
    setBusy(true);setError('');const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
    try{setHits(await searchPlaces(q,c.signal))}catch{setError('Place search is busy. Move the map by hand, or try again.');setHits(null)}finally{clearTimeout(timer);setBusy(false)}}
  function go(h:Hit){const m=map.current,L=leaflet.current;setHits(null);setQuery(h.label);if(!m||!L)return;m.setView([h.lat,h.lon],17);place(L.latLng(h.lat,h.lon),'Map search')}

  return <div className="location-picker">
    {/* Not a <form>: it sits inside the listing form, so Enter searches instead of saving the listing. */}
    <div className="lp-search" role="search">
      <Search size={16} aria-hidden/>
      <input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void find()}}} placeholder="Search a village, street or landmark" aria-label="Search a place on the map" maxLength={120}/>
      <button type="button" className="btn light" onClick={()=>void find()} disabled={busy}>{busy?'Searching…':'Find'}</button>
    </div>
    {hits&&<ul className="lp-hits">{hits.length?hits.map(h=><li key={h.lat+','+h.lon}><button type="button" onClick={()=>go(h)}>{h.label}</button></li>):<li className="muted">No place found. Try a nearby village or landmark.</li>}</ul>}
    <div className="lp-map-wrap">
      <div ref={box} className="lp-map" aria-label="Map: click or drag the pin to the property"/>
      <div className="lp-layers" role="group" aria-label="Map view"><button type="button" className={satellite?'':'active'} aria-pressed={!satellite} onClick={()=>setSatellite(false)}>Map</button><button type="button" className={satellite?'active':''} aria-pressed={satellite} onClick={()=>setSatellite(true)}>Satellite</button></div>
    </div>
    <p className="muted lp-help">Click the map or drag the pin onto the property. Use Satellite to find the plot itself.</p>
    {error&&<p role="status" className="lp-error">{error}</p>}
  </div>;
}
