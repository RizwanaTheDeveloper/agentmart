import { mapImageUrl, planningLayers } from './api';
import { APCRDA_GIS_ORIGIN, LEAFLET_CSS_SRI, LEAFLET_CSS_URL, LEAFLET_JS_SRI, LEAFLET_JS_URL, OSM_TILE_ORIGIN, OSM_TILE_TEMPLATE, UNPKG_ORIGIN } from '../constants';
import { colors, gradients, isDarkTheme } from '../palette';
import { webTypography } from '../buyer-tools/web-theme';
import { darkStyles } from '../buyer-tools/dark-css';
import { pageTranslator } from './translate-page';

export function masterPlanDocument(channel: string, center?: { lat: number; lon: number }, dictionary: Record<string, string> = {}) {
  const literal = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
  const located = center && Number.isFinite(center.lat) && Number.isFinite(center.lon) && Math.abs(center.lat) <= 85 && Math.abs(center.lon) <= 180;
  const homeCenter = located ? [center.lat, center.lon] : [16.52, 80.52];
  const homeZoom = located ? 16 : 12;
  const layers = planningLayers.map(layer => ({ ...layer, url: mapImageUrl(layer.id, [1, 1, 2, 2], 1, 1) }));
  return darkStyles(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' ${UNPKG_ORIGIN}; style-src 'unsafe-inline' ${UNPKG_ORIGIN}; font-src data:; img-src data: blob: ${APCRDA_GIS_ORIGIN} ${OSM_TILE_ORIGIN} ${UNPKG_ORIGIN}; connect-src 'none'; base-uri 'none'; form-action 'none'">
  <link rel="stylesheet" href="${LEAFLET_CSS_URL}" integrity="${LEAFLET_CSS_SRI}" crossorigin="anonymous">
  <style>
*{box-sizing:border-box}
html,body{margin:0;height:100%;color:${colors.ink};overscroll-behavior:none}
/* Pinching zooms only the map, never the page (the page zooming at the same time made the map shake). */
html,body{touch-action:pan-x pan-y}#map{touch-action:none}
html{background-color:${colors.background};background-image:${gradients.page};background-attachment:fixed}
body{display:flex;flex-direction:column}
button,input{font:inherit;min-height:44px}
button{cursor:pointer;border:0;border-radius:999px;padding:10px 20px;font-size:15px;font-weight:700;color:white;background-color:${colors.fill};background-image:${gradients.primary};transition:transform .1s ease}
button:active{transform:scale(.97)}button:disabled{opacity:.55}
button:focus-visible,input:focus-visible{outline:3px solid ${colors.green};outline-offset:2px}
${webTypography}

/* Search: one pill holding the icon, the box and the button. */
.search{flex:none;padding:14px 16px}
.searchbox{display:flex;align-items:center;gap:8px;max-width:640px;padding:5px 5px 5px 16px;border:1px solid ${colors.line};border-radius:999px;background:${colors.surface};box-shadow:0 12px 28px -16px rgba(101,52,220,.5)}
.searchbox:focus-within{border-color:${colors.green}}
.searchbox svg{flex:none;color:${colors.green}}
.searchbox input{flex:1;min-width:0;border:0;padding:8px 0;font-size:16px;color:${colors.ink};background:transparent;outline:none;text-overflow:ellipsis}
.searchbox input::placeholder{color:${colors.muted}}
.searchbox button{flex:none;white-space:nowrap}

.body{display:flex;flex:1;min-height:0;gap:16px;padding:0 16px 16px}
.mapwrap{position:relative;flex:1;min-width:0;min-height:300px;overflow:hidden;isolation:isolate;border:1px solid ${colors.line};border-radius:26px;box-shadow:0 18px 36px -20px rgba(101,52,220,.55)}
#map{width:100%;height:100%}
/* The status floats over the map, so "Loading..." appearing after each move no longer pushes the page down and up. */
#status{position:absolute;z-index:1001;left:50%;bottom:34px;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);padding:8px 16px;border-radius:999px;font-size:12px;line-height:1.5;font-weight:600;text-align:center;color:${colors.ink};background:${colors.surface};box-shadow:0 8px 20px -8px rgba(40,20,90,.45);pointer-events:none}
#status:empty{opacity:0}
#status.error{border-radius:16px}.error{color:${colors.danger}!important}
#reset{position:absolute;z-index:1001;right:12px;top:12px;display:grid;place-items:center;width:44px;height:44px;padding:0;border-radius:15px;color:${colors.green};background:${colors.surface};box-shadow:0 8px 20px -8px rgba(40,20,90,.45)}

aside{width:310px;overflow:auto;display:grid;gap:14px;align-content:start}
.card{min-width:0;padding:16px;border:1px solid ${colors.line};border-radius:24px;background:${colors.surface};box-shadow:0 14px 34px -24px rgba(101,52,220,.5)}
h2{display:flex;align-items:center;gap:10px;margin:0 0 8px;font-size:16px;line-height:1.35;font-weight:800;color:${colors.ink}}
h2 span{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:12px;color:${colors.green};background:${colors.soft}}

/* Each layer is a row with a switch at its end. */
.layer{display:flex;flex-direction:row-reverse;align-items:center;gap:12px;min-height:48px;font-size:14px;font-weight:600;cursor:pointer}
.layer span{flex:1;min-width:0}.layer+.layer{border-top:1px solid ${colors.line}}
.layer input{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:44px;height:26px;min-height:0;margin:0;padding:0;border:0;border-radius:999px;background-color:${isDarkTheme() ? '#5D4A69' : colors.peach};cursor:pointer;transition:background-color .15s ease}
.layer input::after{content:'';position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background-image:linear-gradient(#fff,#fff);box-shadow:0 2px 5px rgba(40,20,90,.35);transition:transform .15s ease}
.layer input:checked{background-color:${colors.fill};background-image:${gradients.primary}}
.layer input:checked::after{transform:translateX(18px)}
.opacity{display:flex;align-items:center;gap:10px;margin:8px 0 12px;padding:8px 14px;border-radius:16px;font-size:13px;font-weight:600;background:${colors.soft}}
.opacity input{flex:1;min-width:0;min-height:28px;margin:0;padding:0;background:transparent;accent-color:${colors.fill}}
#opacityValue{min-width:38px;text-align:right;color:${colors.green};font-weight:800}
#retry{width:100%;color:${colors.green};background-color:${colors.soft};background-image:${gradients.soft}}

.note,.empty,#results>p,#legend p{margin:6px 0 0;font-size:13px;line-height:1.55;color:${colors.muted}}
.record{margin-top:10px;padding:14px;border-radius:18px;background:${colors.soft}}
.record strong{font-size:14px;color:${colors.green}}
.record dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 12px;margin:10px 0 0;font-size:13px;line-height:1.4}
.record dt{color:${colors.muted}}.record dd{margin:0;font-weight:700;overflow-wrap:anywhere}
#legend>div+div{margin-top:12px;padding-top:12px;border-top:1px solid ${colors.line}}#legend strong{font-size:13px}
.legend{display:flex;align-items:center;gap:10px;margin:8px 0;font-size:12.5px;line-height:1.4}.legend img{max-width:36px;max-height:28px;border-radius:6px}
.plotlabel{padding:3px 9px;border:1px solid #d95722;border-radius:999px;font-size:12px;font-weight:700;color:${colors.ink};background:${colors.surface};box-shadow:none}

/* Leaflet's own controls and popups, in the app's look. */
.leaflet-container{font:inherit}
.leaflet-touch .leaflet-bar,.leaflet-bar{overflow:hidden;border:0;border-radius:15px;box-shadow:0 8px 20px -8px rgba(40,20,90,.45)}
.leaflet-touch .leaflet-bar a,.leaflet-bar a{width:42px;height:42px;line-height:42px;font-size:21px;color:${colors.green};background-color:${colors.surface};border-color:${colors.line}}
.leaflet-left .leaflet-control{margin-left:12px}.leaflet-top .leaflet-control{margin-top:12px}
/* The credit line can fill the whole width on a phone: the scale sits above it. */
.leaflet-control-attribution{font-size:10px;line-height:1.5;padding:1px 8px}
.leaflet-bottom.leaflet-left{bottom:16px}.leaflet-control-scale-line{font-size:10px;border-radius:0 0 4px 4px}
.leaflet-popup-content-wrapper{border-radius:18px;color:${colors.ink};background:${colors.surface};box-shadow:0 14px 30px -12px rgba(40,20,90,.5)}
.leaflet-popup-content{margin:14px 16px;font-size:13px}.leaflet-popup-content p{margin:6px 0;line-height:1.4}
.leaflet-popup-content strong{display:block;padding-right:12px;font-size:14px;line-height:1.4;color:${colors.green}}
.leaflet-popup-content small{display:block;margin-top:8px;color:${colors.muted}}

@media(max-width:700px){body{overflow-y:auto;-webkit-overflow-scrolling:touch}.search{padding:12px 14px}.body{flex-direction:column;flex:none;min-height:auto;gap:14px;padding:0 14px 20px}.mapwrap{order:-1;flex:none;height:58vh;min-height:320px}aside{width:100%;overflow:visible}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important}}
</style></head><body>
  <form class="search" id="search"><div class="searchbox"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input id="code" aria-label="CRDA plot code" placeholder="Enter exact CRDA plot code" maxlength="80" required><button id="find" type="submit">Find plot</button></div></form>
  <div class="body"><aside>
    <section class="card"><h2><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg></span>Master plan layers</h2><div id="layers"></div><label class="opacity">Overlay<input id="opacity" type="range" min="10" max="100" value="45" aria-label="Overlay opacity"><span id="opacityValue">45%</span></label><button id="retry" type="button">Refresh layers</button></section>
    <section class="card"><h2><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.5 7-11.5a7 7 0 0 0-14 0C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg></span>Selected plot / location</h2><div id="results" aria-live="polite"><p class="empty">Search a plot code or click the map to inspect the selected layers.</p></div></section>
    <section class="card"><h2><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></svg></span>Source legend</h2><div id="legend"></div></section>
  </aside><div class="mapwrap"><div id="map" aria-label="CRDA master plan map"></div><button id="reset" type="button" aria-label="Reset map" title="Reset map"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.700"/><path d="M3 4v5h5"/></svg></button><div id="status" role="status" aria-live="polite">Loading master plan map...</div></div></div>
  <script>
  const channel=${literal(channel)},layers=${literal(layers)},pending=new Map();let sequence=0;
  const send=(type,data)=>{const message={channel,type,data};if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(message));else parent.postMessage(message,'*')};
  function request(type,data){return new Promise((resolve,reject)=>{const id='plan-'+(++sequence);const timer=setTimeout(()=>{pending.delete(id);reject(Error('The source timed out. Try again.'))},23000);pending.set(id,{resolve,reject,timer});send(type,{...data,id})})}
  window.toolsReply=(id,result)=>{const task=pending.get(id);if(!task)return;clearTimeout(task.timer);pending.delete(id);result.error?task.reject(Error(result.error)):task.resolve(result.data===undefined?result:result.data)};
  window.toolsGo=()=>{};window.androidBack=()=>{};
  window.addEventListener('message',event=>{if(event.source!==parent||event.data?.channel!==channel)return;if(event.data.type==='reply')window.toolsReply(event.data.id,event.data.result)});
  const status=document.getElementById('status');function message(text,error=false){status.textContent=text;status.className=error?'error':''}
  function node(tag,text,parent){const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(parent)parent.appendChild(el);return el}
  function start(){
    if(!window.L){message('Map library could not load. Check your connection and reopen this page.',true);return}
    const homeCenter=${literal(homeCenter)},homeZoom=${homeZoom};
    const map=L.map('map',{preferCanvas:true}).setView(homeCenter,homeZoom);L.control.scale({imperial:false}).addTo(map);
    const Tiles=L.TileLayer.extend({createTile:function(coords,done){const image=document.createElement('img');image.alt='';image.onload=()=>done(null,image);image.onerror=()=>{done(Error('Map tile unavailable'),image)};if(window.ReactNativeWebView)image.src=this.getTileUrl(coords);else request('tile',{z:coords.z,x:coords.x,y:coords.y}).then(result=>image.src=result.image).catch(()=>image.onerror());return image}});
    new Tiles('${OSM_TILE_TEMPLATE}',{maxZoom:19,updateWhenZooming:false,keepBuffer:4,attribution:'&copy; OpenStreetMap contributors | APCRDA GIS'}).addTo(map);
    const enabled=new Set(layers.filter(x=>x.enabled).map(x=>x.id)),overlays=new Map(),legendCache=new Map();let selection=null,revision=0,stale=[],lookupRevision=0;
    for(const layer of layers){const label=node('label',undefined,document.getElementById('layers'));label.className='layer';const input=node('input',undefined,label);input.type='checkbox';input.checked=enabled.has(layer.id);input.setAttribute('aria-label',layer.name);node('span',layer.name,label);input.onchange=()=>{input.checked?enabled.add(layer.id):enabled.delete(layer.id);draw();void legend()}}
    async function legend(){const target=document.getElementById('legend');target.replaceChildren();for(const layer of layers.filter(x=>enabled.has(x.id))){const group=node('div',undefined,target);node('strong',layer.name,group);try{if(!legendCache.has(layer.id))legendCache.set(layer.id,request('planning',{action:'legend',layer:layer.id}).catch(error=>{legendCache.delete(layer.id);throw error}));const data=await legendCache.get(layer.id);for(const entry of data.entries){const row=node('div',undefined,group);row.className='legend';const image=node('img',undefined,row);image.src=entry.image;image.alt='';node('span',entry.label,row)}}catch{node('p','Legend unavailable for this layer.',group)}}}
    function draw(){const current=++revision;const bounds=map.getBounds(),size=map.getSize();if(!size.x||!size.y)return;const sw=map.options.crs.project(bounds.getSouthWest()),ne=map.options.crs.project(bounds.getNorthEast());for(const overlay of overlays.values())stale.push(overlay);overlays.clear();const dropStale=()=>{if(current!==revision)return;for(const overlay of stale.splice(0))map.removeLayer(overlay)};const zoomedOut=map.getZoom()<15,active=layers.filter(x=>enabled.has(x.id)&&!(zoomedOut&&x.id==='plots'));if(!enabled.size){dropStale();message('No planning layers selected.');return}if(!active.length){dropStale();message('');return}let loaded=0,failed=0;message('Loading selected APCRDA layers...');for(const layer of active){const url=new URL(layer.url);const ratio=Math.min(1,1600/size.x,1600/size.y);url.searchParams.set('bbox',[sw.x,sw.y,ne.x,ne.y].join(','));url.searchParams.set('size',Math.max(1,Math.round(size.x*ratio))+','+Math.max(1,Math.round(size.y*ratio)));const overlay=L.imageOverlay(url.toString(),bounds,{opacity:Number(document.getElementById('opacity').value)/100,interactive:false});let settled=false;const finish=ok=>{if(settled||current!==revision)return;settled=true;clearTimeout(timer);ok?loaded++:failed++;if(loaded+failed===active.length){dropStale();message(failed?'Some APCRDA layers are unavailable. Use Refresh layers to retry.':'',failed>0)}};const timer=setTimeout(()=>finish(false),20000);overlay.on('load',()=>finish(true));overlay.on('error',()=>finish(false));overlay.addTo(map);overlays.set(layer.id,overlay)}}
    let drawTimer;map.on('moveend',()=>{clearTimeout(drawTimer);drawTimer=setTimeout(draw,250)});map.on('resize',()=>map.invalidateSize());document.getElementById('opacity').oninput=event=>{const value=Number(event.target.value);document.getElementById('opacityValue').textContent=value+'%';for(const overlay of overlays.values())overlay.setOpacity(value/100)};document.getElementById('retry').onclick=()=>{draw();void legend()};document.getElementById('reset').onclick=()=>{++lookupRevision;map.closePopup();document.getElementById('find').disabled=false;document.getElementById('code').value='';document.getElementById('results').replaceChildren(node('p','Search a plot code or click the map.'));if(selection){map.removeLayer(selection);selection=null}map.setView(homeCenter,homeZoom);draw()};
    const labels={plot_code:'Plot code',plot_no:'Plot number',village:'Village',lpsvillage:'LPS village',plot_categ:'Plot category',township:'Township',sector:'Sector',colony:'Colony',block:'Block',plot_code_old:'Previous plot code',rs_no:'Survey number',extn_sqyrd:'Area (sq yd)',area_sqm:'Area (sq m)',lu_code:'Land-use code',lu_desc:'Land use',zoning:'Zoning',zone:'Zone',gp_landuse:'GIS land use',gp_zone:'GIS zone',rd_width_m:'Road width (m)',Rd_Name:'Road name',Rd_Class:'Road class',Rd_Width:'Road width (source units)',Category:'Category',FSI:'FSI',Area_Acres:'Area (acres)'};
    function render(data,layer,target){if(!data.features.length)return;for(const feature of data.features){const card=node('div',undefined,target);card.className='record';node('strong',layer.name,card);const list=node('dl',undefined,card);let count=0;for(const [key,value]of Object.entries(feature.properties||{})){if(value===null||value==='')continue;node('dt',labels[key]||key,list);node('dd',value,list);count++}if(!count)node('p','No public attributes supplied.',card);const date=node('p','Retrieved '+new Date(data.retrievedAt).toLocaleString(),card);date.className='note'}if(data.exceededTransferLimit)node('p','Only the first 10 matches are shown.',target)}
    async function lookup(action,point){
      const current=++lookupRevision,target=document.getElementById('results');
      target.replaceChildren(node('p','Checking APCRDA...'));document.getElementById('find').disabled=true;
      map.closePopup();if(selection){map.removeLayer(selection);selection=null}
      const popupBody=action==='identify'?node('div','Looking up CRDA plot...'):null;
      const pointPopup=popupBody?L.popup({maxWidth:260,maxHeight:180,autoPanPadding:[12,12]}).setLatLng([point.lat,point.lon]).setContent(popupBody).openOn(map):null;
      try{
        // Plot identification remains available when its visual overlay is hidden.
        const chosen=action==='plot'?[layers[0]]:layers.filter(layer=>layer.id==='plots'||enabled.has(layer.id));
        const results=await Promise.all(chosen.map(async layer=>{
          try{return {layer,data:await request('planning',{action,layer:layer.id,code:document.getElementById('code').value,...point})}}
          catch(error){return {layer,error}}
        }));
        if(current!==lookupRevision)return;
        target.replaceChildren();let found=0,failed=0;
        for(const result of results){if(result.error){failed++;node('p',result.layer.name+': '+result.error.message,target);continue}found+=result.data.features.length;render(result.data,result.layer,target)}
        if(!found&&!failed)node('p',action==='plot'?'No plot with that code was found. Check your allotment letter or the seller-supplied code.':'No matching public feature was returned. This does not establish approval status or ownership.',target);
        if(action==='plot'&&results.some(result=>result.data&&result.data.partialMatch))node('p','No exact match. Showing plots whose code contains what you typed.',target);
        if(popupBody){
          popupBody.replaceChildren();const plots=results.find(result=>result.layer.id==='plots');
          const features=plots?.data?.features.filter(feature=>feature.properties?.plot_code)||[];
          if(features.length){
            for(const feature of features){
              const p=feature.properties;node('strong','CRDA plot code: '+p.plot_code,popupBody);
              for(const [label,value]of [['Plot number',p.plot_no],['Village',p.village||p.lpsvillage],['Category',p.plot_categ],['Area (sq yd)',p.extn_sqyrd],['Land use',p.lu_desc]])if(value!==null&&value!==undefined&&value!=='')node('p',label+': '+value,popupBody);
            }
          }else node('p',plots?.error?'CRDA plot lookup is unavailable. Click again to retry.':'No CRDA plot number is mapped at this location.',popupBody);
          node('small','Source: public APCRDA GIS',popupBody);pointPopup.update();
        }
        const features=results.flatMap(result=>result.data?.features||[]).filter(feature=>feature.geometry);
        if(features.length){
          selection=L.geoJSON({type:'FeatureCollection',features},{style:{color:'#d95722',weight:4,fillColor:'#ffd400',fillOpacity:.35},pointToLayer:(feature,latlng)=>L.circleMarker(latlng,{radius:7}),onEachFeature:(feature,shape)=>{
            const code=feature.properties?.plot_code;if(code)shape.bindTooltip(node('span',String(code)),{permanent:true,direction:'top',className:'plotlabel'});
          }}).addTo(map);
          if(action==='plot'&&selection.getBounds().isValid())map.fitBounds(selection.getBounds(),{padding:[25,25],maxZoom:18});
        }
      }catch(error){
        if(current!==lookupRevision)return;target.replaceChildren(node('p','Could not display this location. Please try again.'));
        if(popupBody)popupBody.replaceChildren(node('p','CRDA plot lookup is unavailable. Click again to retry.'));
      }finally{if(current===lookupRevision)document.getElementById('find').disabled=false}
    }
    document.getElementById('search').onsubmit=event=>{event.preventDefault();void lookup('plot',{})};map.on('click',event=>{void lookup('identify',{lat:event.latlng.lat,lon:event.latlng.lng})});
    const resize=new ResizeObserver(()=>map.invalidateSize());resize.observe(document.getElementById('map'));draw();void legend();send('ready',{});
  }
  </script><script src="${LEAFLET_JS_URL}" integrity="${LEAFLET_JS_SRI}" crossorigin="anonymous" onload="start()" onerror="message('Map library unavailable. Check your connection and reopen this page.',true)"></script><script>(${pageTranslator})(${literal(dictionary)})</script></body></html>`);
}
