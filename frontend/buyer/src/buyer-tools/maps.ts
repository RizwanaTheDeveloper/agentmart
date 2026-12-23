import { OSM_TILE_ORIGIN } from '../constants';

export const mapProvider = {
  name: 'OpenStreetMap',
  origin: OSM_TILE_ORIGIN,
  copyright: 'https://www.openstreetmap.org/copyright',
};

// Render the original pins/polygons, then load only the visible street tiles.
// Web requests go through the parent browser so sandbox isolation does not strip
// the HTTP Referer. Native WebView requests carry the iSmart Realty user agent.
export const mapAdapter = `
  // Attach point lookup to every embedded map while retaining pin selection and dragging.
  const originalMakeMapWithCrda=makeMap;
  makeMap=function(...args){
    originalMakeMapWithCrda(...args);
    const id=args[0],el=document.getElementById(id);if(!el||!maps[id])return;
    const down=el.onpointerdown,up=el.onpointerup;let pressed=null;
    el.onpointerdown=event=>{
      if(event.target.closest('.crda-map-popup'))return;
      pressed=event.target.closest('button,a,input,select')?null:{x:event.clientX,y:event.clientY};
      if(down)down.call(el,event);
    };
    el.onpointerup=event=>{
      const start=pressed;pressed=null;if(up)up.call(el,event);
      if(!start||!el.isConnected||Math.abs(event.clientX-start.x)+Math.abs(event.clientY-start.y)>8)return;
      const m=maps[id],rect=el.getBoundingClientRect(),center=world(m.lat,m.lon,m.z);
      const point=unworld(center[0]+event.clientX-rect.left-rect.width/2,center[1]+event.clientY-rect.top-rect.height/2,m.z);
      void crdaMapPoint(el,m,point[0],((point[1]+540)%360)-180);
    };
    const caption=el.querySelector('.mapcaption');if(caption)caption.textContent=maps[id].pick?'Tap to set a pin and look up its CRDA number':'Drag to explore. Tap the map for its CRDA plot number.';
  };
  async function crdaMapPoint(el,m,lat,lon){
    const sequence=m.crdaSequence=(m.crdaSequence||0)+1;
    el.querySelector('.crda-map-popup')?.remove();
    const panel=document.createElement('div');panel.className='crda-map-popup';panel.setAttribute('role','status');
    Object.assign(panel.style,{position:'absolute',left:'12px',top:'12px',width:'260px',maxWidth:'calc(100% - 70px)',maxHeight:'calc(100% - 64px)',overflow:'auto',padding:'16px',background:'white',color:'#31293E',borderRadius:'10px',boxShadow:'0 3px 14px #0003',zIndex:20,fontSize:'13px',lineHeight:'1.5'});
    const close=document.createElement('button');close.type='button';close.textContent='Close';close.setAttribute('aria-label','Close CRDA plot details');close.style.cssText='float:right;min-height:32px;margin:0 0 8px 8px';
    close.onclick=event=>{event.stopPropagation();m.crdaSequence++;panel.remove()};panel.appendChild(close);
    const content=document.createElement('div');content.textContent='Looking up CRDA number...';panel.appendChild(content);el.appendChild(panel);
    try{
      const result=await request('planning',{action:'identify',layer:'plots',lat,lon});
      if(!el.isConnected||maps[m.id]!==m||m.crdaSequence!==sequence)return;
      const features=result.data?.features||[];content.replaceChildren();
      const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=String(text);content.appendChild(node)};
      const plots=features.filter(feature=>feature.properties?.plot_code);
      if(!plots.length)add('p','No CRDA plot number is mapped at this location.');
      for(const feature of plots){const p=feature.properties;add('strong','CRDA plot code: '+p.plot_code);for(const [label,value]of [['Plot number',p.plot_no],['Village',p.village||p.lpsvillage],['Land use',p.lu_desc]])if(value!==null&&value!==undefined&&value!=='')add('p',label+': '+value)}
      add('small','Source: public APCRDA GIS');
    }catch{
      if(el.isConnected&&maps[m.id]===m&&m.crdaSequence===sequence)content.textContent='CRDA lookup is unavailable. Tap the map again to retry.';
    }
  }
  const tileRequests=new Map();
  const originalDrawMap=drawMap;
  drawMap=function(id){
    if(maps[id])maps[id].crdaSequence=(maps[id].crdaSequence||0)+1;
    document.getElementById(id)?.querySelector('.crda-map-popup')?.remove();
    originalDrawMap(id);
    const el=document.getElementById(id);if(!el)return;
    const images=[...el.querySelectorAll('img[data-osm-tile]')];
    const status=el.querySelector('.mapstatus');
    if(!images.length||!status)return;
    const generation=String(Number(el.dataset.mapGeneration||0)+1);el.dataset.mapGeneration=generation;
    el.querySelector('.mapretry')?.remove();
    status.setAttribute('role','status');status.textContent='Loading OpenStreetMap…';
    let loaded=0,failed=0;
    const retry=document.createElement('button');retry.type='button';retry.className='mapretry';
    retry.textContent='Retry';retry.setAttribute('aria-label','Retry map');retry.hidden=true;
    retry.onclick=()=>drawMap(id);el.querySelector('.mapcredit').appendChild(retry);
    function update(){if(!status.isConnected||el.dataset.mapGeneration!==generation)return;
      if(loaded+failed<images.length)return;
      status.textContent=loaded?(failed?'OpenStreetMap • some tiles unavailable':'OpenStreetMap • zoom '+maps[id].z):'Map unavailable. Check your connection and retry.';
      retry.hidden=failed===0;
    }
    for(const image of images){
      image.removeAttribute('onload');image.removeAttribute('onerror');
      let settled=false;
      const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);if(ok)loaded++;else{failed++;tileRequests.delete(image.dataset.osmTile)}update()};
      const timer=setTimeout(()=>finish(false),25000);
      image.onload=()=>finish(true);image.onerror=()=>finish(false);
      const url=image.dataset.osmTile;
      if(window.ReactNativeWebView){image.src=url;continue}
      let task=tileRequests.get(url);
      if(!task){
        const parts=new URL(url).pathname.slice(1).replace('.png','').split('/').map(Number);
        task=request('tile',{z:parts[0],x:parts[1],y:parts[2]}).then(r=>r.image);
        tileRequests.set(url,task);
        task.catch(()=>tileRequests.delete(url));
        // Small session cache; normal HTTP caching remains enabled by the browser.
        if(tileRequests.size>64)tileRequests.delete(tileRequests.keys().next().value);
      }
      task.then(src=>{if(image.isConnected&&!settled)image.src=src;else{clearTimeout(timer);settled=true}}).catch(()=>finish(false));
    }
  };
  // Smooth dragging and pinch zoom: the map follows the fingers with a GPU transform while they
  // move, and the real redraw happens once on release. The previous tiles stay underneath as a
  // "ghost" layer (scaled after a zoom) until the new tiles load, so the map never flashes blank.
  const panDrawMap=drawMap;
  drawMap=function(id){
    const el=document.getElementById(id),m=maps[id];
    const drawn=el&&m&&el.dataset.panLat!==undefined?{lat:+el.dataset.panLat,lon:+el.dataset.panLon,z:+el.dataset.panZ}:null;
    const old=el&&el.querySelector('.maptiles');
    const dz=drawn?m.z-drawn.z:0;
    let ghost=null;
    if(old&&drawn&&Math.abs(dz)<=3&&old.querySelector('img')){ghost=old.cloneNode(true);ghost.className='maptiles-ghost';ghost.querySelectorAll('img').forEach(i=>i.removeAttribute('data-osm-tile'));}
    if(el&&!ghost)el.querySelectorAll('.maptiles-ghost').forEach(g=>g.remove());
    panDrawMap(id);
    if(!el||!el.isConnected||!m)return;
    el.dataset.panLat=m.lat;el.dataset.panLon=m.lon;el.dataset.panZ=m.z;
    if(!ghost)return;
    // A point at screen position s before the redraw sits at s*k+c after it (k = zoom scale).
    const k=2**dz,w=el.clientWidth,h=el.clientHeight,was=world(drawn.lat,drawn.lon,drawn.z),now=world(m.lat,m.lon,m.z);
    const cx=(was[0]-w/2)*k-(now[0]-w/2),cy=(was[1]-h/2)*k-(now[1]-h/2);
    const tiles=el.querySelector('.maptiles');
    tiles.parentNode.insertBefore(ghost,tiles);
    el.querySelectorAll('.maptiles-ghost').forEach(g=>{
      g.style.left=(parseFloat(g.style.left)||0)*k+cx+'px';g.style.top=(parseFloat(g.style.top)||0)*k+cy+'px';
      if(k!==1)g.querySelectorAll('img').forEach(i=>{const size=(parseFloat(i.style.width)||256)*k;i.style.left=parseFloat(i.style.left)*k+'px';i.style.top=parseFloat(i.style.top)*k+'px';i.style.width=i.style.height=size+'px'});
    });
    // Keep at most two ghosts so rapid gestures stay light.
    const ghosts=el.querySelectorAll('.maptiles-ghost');if(ghosts.length>2)ghosts[0].remove();
    const generation=el.dataset.ghostGeneration=String(Number(el.dataset.ghostGeneration||0)+1);
    const images=[...tiles.querySelectorAll('img')];let left=images.length;
    const clear=()=>{if(el.dataset.ghostGeneration===generation)el.querySelectorAll('.maptiles-ghost').forEach(g=>g.remove())};
    const settle=()=>{if(--left<=0)clear()};
    images.forEach(image=>{if(image.complete&&image.naturalWidth)settle();else{image.addEventListener('load',settle,{once:true});image.addEventListener('error',settle,{once:true})}});
    if(!images.length)clear();
    setTimeout(clear,6000);
  };
  const panMakeMap=makeMap;
  makeMap=function(...args){
    panMakeMap(...args);
    const id=args[0],el=document.getElementById(id);if(!el||!maps[id])return;
    const down=el.onpointerdown,move=el.onpointermove,up=el.onpointerup,cancel=el.onpointercancel;
    // points: fingers on the map. drag: one-finger pan. pinch: two-finger zoom. ended: a pinch
    // finished, so the remaining finger is ignored until every finger is lifted.
    const points=new Map();let drag=null,pinch=null,ended=false,frame=0,transform='';
    const rect=()=>el.getBoundingClientRect();
    const layers=()=>el.querySelectorAll('.maptiles,.maptiles-ghost,.mapoverlay');
    const paint=()=>{frame=0;layers().forEach(n=>{n.style.transform=transform;n.style.transformOrigin=pinch?pinch.ox+'px '+pinch.oy+'px':''})};
    const schedule=t=>{transform=t;if(!frame)frame=requestAnimationFrame(paint)};
    const clearView=()=>{if(frame)cancelAnimationFrame(frame);frame=0;transform='';el.classList.remove('map-dragging');layers().forEach(n=>{n.style.transform='';n.style.transformOrigin=''})};
    const pair=()=>{const [a,b]=[...points.values()];return {d:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
    const startPinch=()=>{
      const p=pair(),r=rect();drag=null;
      pinch={d:p.d,x:p.x,y:p.y,ox:p.x-r.left,oy:p.y-r.top,scale:1,mx:0,my:0};
      el.classList.add('map-dragging');
      if(cancel)cancel.call(el,new PointerEvent('pointercancel')); // the original handlers must not see a drag or a tap
    };
    const finishPinch=()=>{
      const m=maps[id],p=pinch;pinch=null;ended=true;
      const z=Math.max(4,Math.min(19,m.z+Math.round(Math.log2(p.scale)))),k=2**(z-m.z);
      const w=el.clientWidth,h=el.clientHeight,c=world(m.lat,m.lon,m.z);
      // The map point that was under the fingers stays under where the fingers ended.
      const fx=(c[0]-w/2+p.ox)*k,fy=(c[1]-h/2+p.oy)*k;
      const ll=unworld(fx-(p.ox+p.mx)+w/2,fy-(p.oy+p.my)+h/2,z);
      const commit=()=>{clearView();m.z=z;m.lat=Math.max(-84,Math.min(84,ll[0]));m.lon=((ll[1]+540)%360)-180;drawMap(id)};
      // Ease from the pinched size to the nearest zoom level, then redraw, instead of snapping.
      if(frame){cancelAnimationFrame(frame);frame=0}
      const from='translate3d('+p.mx+'px,'+p.my+'px,0) scale('+p.scale+')',to='translate3d('+p.mx+'px,'+p.my+'px,0) scale('+k+')';
      settle(el,[...layers()],from,to,p.ox+'px '+p.oy+'px',180,commit);
    };
    el.onpointerdown=event=>{
      if(ended)return;
      if(points.size>=2)return;
      if(points.size===1&&event.target.closest('.crda-map-popup'))return;
      points.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(points.size===2){try{el.setPointerCapture(event.pointerId)}catch{}startPinch();return}
      if(down)down.call(el,event);
      if(event.target.closest('button,a,input,select,.crda-map-popup'))return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    };
    el.onpointermove=event=>{
      if(!points.has(event.pointerId))return;
      points.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(pinch){
        const p=pair();pinch.scale=Math.max(1/8,Math.min(8,p.d/pinch.d));pinch.mx=p.x-pinch.x;pinch.my=p.y-pinch.y;
        schedule('translate3d('+pinch.mx+'px,'+pinch.my+'px,0) scale('+pinch.scale+')');return;
      }
      if(move)move.call(el,event);
      if(!drag||event.pointerId!==drag.id)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!el.classList.contains('map-dragging')){if(Math.abs(dx)+Math.abs(dy)<=4)return;el.classList.add('map-dragging')}
      schedule('translate3d('+dx+'px,'+dy+'px,0)');
    };
    // Clear the transform in the same task as the redraw, so nothing jumps between frames.
    const release=(event,cancelled)=>{
      if(!points.has(event.pointerId))return;
      points.delete(event.pointerId);
      if(pinch){finishPinch();return}
      if(ended){if(!points.size)ended=false;return}
      const own=drag&&drag.id===event.pointerId;drag=null;clearView();
      if(cancelled){if(cancel)cancel.call(el,event)}else if(own||!points.size){if(up)up.call(el,event)}
    };
    el.onpointerup=event=>release(event,false);
    el.onpointercancel=event=>release(event,true);
  };
  // Plays one short transform animation on the map layers, then runs done() in the same task as the
  // animations are removed, so the redraw replaces the scaled picture without a visible jump.
  function settle(el,nodes,from,to,origin,duration,done){
    if(!nodes.length||window.matchMedia('(prefers-reduced-motion: reduce)').matches){done();return}
    nodes.forEach(n=>{n.style.transformOrigin=origin});
    const animations=nodes.map(n=>n.animate([{transform:from},{transform:to}],{duration,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}));
    let finished=false;const end=()=>{if(finished)return;finished=true;animations.forEach(a=>a.cancel());nodes.forEach(n=>{n.style.transformOrigin=''});if(el.isConnected)done()};
    animations[0].finished.then(end,end);
  }
  // The + and − buttons: the map grows or shrinks smoothly around its centre, then redraws at the new zoom.
  // Old tiles stay underneath (scaled) until the sharp ones load, so it never flashes blank.
  const instantZoomMap=zoomMap;
  zoomMap=function(id,d){
    const el=document.getElementById(id),m=maps[id];
    if(!el||!m)return instantZoomMap(id,d);
    if(el.dataset.zooming)return;
    const z=Math.max(4,Math.min(19,m.z+d));if(z===m.z)return;
    el.dataset.zooming='1';
    settle(el,[...el.querySelectorAll('.maptiles,.maptiles-ghost,.mapoverlay')],'scale(1)','scale('+2**(z-m.z)+')','50% 50%',220,()=>{delete el.dataset.zooming;instantZoomMap(id,d)});
    if(!el.isConnected)delete el.dataset.zooming;
  };
  let resizeMapTimer;
  window.addEventListener('resize',()=>{clearTimeout(resizeMapTimer);resizeMapTimer=setTimeout(()=>{
    Object.keys(maps).forEach(id=>{const el=document.getElementById(id);if(el&&el.clientWidth)drawMap(id)});
  },150)});
`;
