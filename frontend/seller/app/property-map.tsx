'use client';
import {useEffect,useRef,useState} from 'react';
import {Badge,Empty} from './ui';
import {money,type Item} from '../lib/model';
import SegmentedSelector from './segmented-selector';
import { ESRI_IMAGERY_TILE_TEMPLATE, GOOGLE_MAPS_SEARCH_URL, OSM_TILE_TEMPLATE, leafletUrl } from '../lib/constants';

let loader:Promise<any>|null=null;
export function loadLeaflet():Promise<any>{
  if(typeof window==='undefined')return Promise.reject();
  if((window as any).L)return Promise.resolve((window as any).L);
  if(loader)return loader;
  loader=new Promise((resolve,reject)=>{
    const css=document.createElement('link');css.rel='stylesheet';css.href=leafletUrl('leaflet.css');document.head.appendChild(css);
    const js=document.createElement('script');js.src=leafletUrl('leaflet.js');js.onload=()=>resolve((window as any).L);js.onerror=()=>{loader=null;reject(new Error('Map could not load'))};document.head.appendChild(js);
  });
  return loader;
}
const located=(p:Item)=>Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lon))&&p.lat!==''&&p.lon!==''&&p.lat!=null&&p.lon!=null&&Math.abs(Number(p.lat))<=90&&Math.abs(Number(p.lon))<=180;

export default function PropertyMap({properties,onOpen,onEdit,canEdit}:{properties:Item[];onOpen:(p:Item)=>void;onEdit:(p:Item)=>void;canEdit:boolean}){
  const box=useRef<HTMLDivElement>(null),map=useRef<any>(null),tiles=useRef<{street:any;satellite:any}|null>(null),layer=useRef<any>(null),open=useRef(onOpen);
  useEffect(()=>{open.current=onOpen});
  const [filter,setFilter]=useState('All'),[error,setError]=useState(''),[satView,setSatView]=useState(false);
  // Street / Satellite: our own toggle, not Leaflet's layers control (its hidden radios re-render on every tap and made the pills jump).
  const showSatellite=(on:boolean)=>{const t=tiles.current,m=map.current;if(!t||!m||on===satView)return;m.removeLayer(on?t.street:t.satellite);(on?t.satellite:t.street).addTo(m);setSatView(on)};
  const shown=properties.filter(p=>filter==='All'||(filter==='Published'?p.published:!p.published));
  const pins=shown.filter(located),missing=shown.filter(p=>!located(p));
  useEffect(()=>{
    let dead=false;
    loadLeaflet().then(L=>{
      if(dead||!box.current)return;
      if(!map.current){map.current=L.map(box.current,{scrollWheelZoom:false}).setView([16.5,80.6],9);const holder=box.current;map.current.on('zoomstart',()=>holder.classList.add('map-zooming')).on('zoomend',()=>holder.classList.remove('map-zooming'));const street=L.tileLayer(OSM_TILE_TEMPLATE,{maxZoom:19,updateWhenZooming:false,keepBuffer:4,attribution:'© OpenStreetMap contributors'}),satellite=L.tileLayer(ESRI_IMAGERY_TILE_TEMPLATE,{maxZoom:19,updateWhenZooming:false,keepBuffer:4,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'});street.addTo(map.current);tiles.current={street,satellite};layer.current=L.layerGroup().addTo(map.current)}
      layer.current.clearLayers();
      const pts:any[]=[];
      pins.forEach(p=>{
        const ll=[Number(p.lat),Number(p.lon)];pts.push(ll);
        const icon=L.divIcon({className:'',html:`<span class="map-marker ${p.published?'live':''}"><span class="map-pin ${p.published?'live':''}"></span></span>`,iconSize:[34,42],iconAnchor:[17,40],popupAnchor:[0,-36]});
        const m=L.marker(ll,{icon,title:p.title}).addTo(layer.current);
        const esc=(v:any)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] as string));
        const where=[p.type,p.village||p.city].filter(Boolean).join(' · ');
        m.bindPopup(`<div class="map-pop"><span class="map-pop-tag ${p.published?'live':''}">${p.published?'Published':'Private draft'}</span><strong>${esc(p.title)}</strong>${where?`<small>${esc(where)}</small>`:''}${p.price?`<b>${esc(money(p.price))}</b>`:''}<div class="map-pop-actions"><button type="button" data-open>View details</button><a href="${GOOGLE_MAPS_SEARCH_URL}${ll[0]},${ll[1]}" target="_blank" rel="noopener noreferrer">Google Maps</a></div></div>`,{className:'map-popup',maxWidth:260,minWidth:200});
        m.on('popupopen',(e:{popup:{getElement():HTMLElement|undefined}})=>{e.popup.getElement()?.querySelector('[data-open]')?.addEventListener('click',()=>open.current(p))});
      });
      if(pts.length)map.current.fitBounds(pts,{padding:[40,40],maxZoom:pts.length>1?15:13});
      setTimeout(()=>map.current&&map.current.invalidateSize(),50);
    }).catch(e=>setError(e?.message||'Map could not load'));
    return()=>{dead=true};
  },[pins.map(p=>p.id+p.lat+p.lon+p.published).join('|')]);
  useEffect(()=>()=>{if(map.current){map.current.remove();map.current=null}},[]);
  return <>
    <SegmentedSelector className="map-status-selector" ariaLabel="Filter map by listing status" value={filter} onChange={setFilter} options={[{value:'All',label:'All properties',count:properties.length},{value:'Published',label:'Published',count:properties.filter(p=>p.published).length},{value:'Private drafts',label:'Private drafts',count:properties.filter(p=>!p.published).length}]}/>
    {error?<Empty title="Map unavailable" description={error+'. Check your connection and try again.'}/>:<div className="panel map-panel"><div ref={box} className="property-map" role="region" aria-label="Map of your properties"/><div className="lp-layers map-layers" role="group" aria-label="Map view"><button type="button" className={satView?'':'active'} aria-pressed={!satView} onClick={()=>showSatellite(false)}>Street</button><button type="button" className={satView?'active':''} aria-pressed={satView} onClick={()=>showSatellite(true)}>Satellite</button></div><div className="map-legend"><span><i className="map-pin live"/>Published</span><span><i className="map-pin"/>Private draft</span></div></div>}
    {!properties.length&&<Empty title="No properties yet" description="Add a property with a location to see it on the map."/>}
    {missing.length>0&&<section className="panel padded map-missing"><div className="section-heading"><div><h2>No location yet</h2></div></div>{missing.map(p=><div key={p.id} className="followup-row"><span className="followup-text"><strong>{p.title}</strong><small>{p.type} · {p.village||p.city||'No address'} · {money(p.price)}</small></span><Badge>{p.published?'Published':'Draft'}</Badge>{canEdit&&<button className="text-btn" onClick={()=>onEdit(p)}>Add location</button>}</div>)}</section>}
  </>;
}
