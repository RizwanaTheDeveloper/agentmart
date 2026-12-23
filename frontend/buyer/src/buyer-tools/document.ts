import assets from './vendor/assets.json';
import { colors } from '../palette';
import { webTheme } from './web-theme';
import { darkStyles } from './dark-css';
import { mapAdapter } from './maps';
import { mapTheme } from './map-theme';

// Load one extra ring of street tiles around the visible map, so dragging reveals map instead of empty edges.
const TILE_LOOP = 'for(let x=Math.floor(left/256);x<=Math.floor((left+w)/256);x++)for(let y=Math.floor(top/256);y<=Math.floor((top+h)/256);y++)';
const paddedTiles = (source: string) => source.replace(TILE_LOOP,
  'for(let x=Math.floor(left/256)-1;x<=Math.floor((left+w)/256)+1;x++)for(let y=Math.floor(top/256)-1;y<=Math.floor((top+h)/256)+1;y++)');

// The APK's UI is kept in an isolated document. Its storage and Android-only
// bridges are adapted here; it never receives access to the current app store.
export function toolsDocument(storage: Record<string, string>, channel: string) {
  const literal = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
  const script = (value: string) => value.replace(/<\/script/gi, '<\\/script');
  const bootstrap = `
    const channel=${literal(channel)};
    const send=(type,data)=>{const msg=JSON.stringify({channel,type,data});
      if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(msg);
      else parent.postMessage(JSON.parse(msg),'*');};
    const values=${literal(storage)};
    Object.defineProperty(window,'localStorage',{value:{
      getItem:k=>Object.prototype.hasOwnProperty.call(values,k)?values[k]:null,
      setItem:(k,v)=>{values[k]=String(v);send('storage',values)},
      removeItem:k=>{delete values[k];send('storage',values)},
      clear:()=>{Object.keys(values).forEach(k=>delete values[k]);send('storage',values)},
      key:n=>Object.keys(values)[n]||null,get length(){return Object.keys(values).length}
    }});
    const pending=new Map();let sequence=0;
    window.toolsReply=function(id,result){const p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timer);
      if(result.error)p.reject(Error(result.error));else p.resolve(result);};
    function request(type,data){return new Promise((resolve,reject)=>{const id='bridge'+(++sequence);
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('Source timed out. Please try again.'))},105000);
      pending.set(id,{resolve,reject,timer});send(type,{...data,id});});}
    window.AndroidApp={
      share:(title,text)=>send('share',{title,text}),
      configureBackend:origin=>{try{const u=new URL(origin);return u.protocol==='https:'&&u.origin===origin}catch{return false}},
      firmRequest:raw=>{const r=JSON.parse(raw);request('api',r).then(v=>window.firmReceive(r.id,v)).catch(e=>window.firmReceive(r.id,{status:503,data:{error:e.message}}))}
    };
    const originalFetch=window.fetch.bind(window);
    window.fetch=(input,options)=>{
      if(typeof input==='string'&&/^\\/(crda-query|nearby-query|development-query)\\?/.test(input)){
        return request('source',{path:input}).then(r=>({ok:r.status>=200&&r.status<300,status:r.status,json:async()=>r.data}));
      }
      return originalFetch(input,options);
    };
    document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;
      const href=a.getAttribute('href');if(/^(https?:|tel:|mailto:)/i.test(href)){e.preventDefault();send('link',{url:href})}
    });
    window.addEventListener('message',e=>{if(e.source!==parent||e.data?.channel!==channel)return;
      if(e.data.type==='reply')window.toolsReply(e.data.id,e.data.result);
      if(e.data.type==='navigate'&&['home','map','legal','crda'].includes(e.data.destination))window.toolsGo?.(e.data.destination);
    });
    window.addEventListener('error',()=>send('error',{message:'This tool could not open. Use the tools menu to try another screen.'}));
  `;
  const adaptation = `
    ${mapAdapter}
    // The Buyer map shows only listings that sellers have published, with no sample or reference pins.
    const publishedMap=new Map();
    const baseGo=go;
    go=function(name,a){if(name==='detail'&&a&&publishedMap.has(a.id)){send('open-property',{id:a.id});return}baseGo(name,a)};
    window.openPublished=function(id){send('open-property',{id:id})};
    mapPage=function(){
      $('app').innerHTML='<div class="eyebrow">PUBLISHED PROPERTIES</div><h1>Explore on the map</h1><div id="mainmap" class="map"></div><div class="notice blue" id="mapNote">Loading published properties…</div><div class="panel"><h3>Published properties<span class="mapcount" id="mapCount" hidden></span></h3><div id="mapList"></div></div>';
      makeMap('mainmap',[],[],16.51,80.47,12);
      request('published',{}).then(function(r){
        const all=r.listings||[];publishedMap.clear();all.forEach(function(p){publishedMap.set(p.id,p)});
        const located=all.filter(function(p){return coords(p.lat,p.lon)});
        if(located.length)makeMap('mainmap',located,[],located[0].lat,located[0].lon,located.length>1?12:15);
        $('mapNote').textContent=all.length?'':'No properties have been published yet.';$('mapNote').style.display=all.length?'none':'';
        $('mapList').innerHTML=all.map(function(p){return '<div class="listrow'+(coords(p.lat,p.lon)?'':' nopin')+'" data-id="'+esc(p.id)+'" onclick="openPublished(this.dataset.id)"><i></i><strong>'+esc(p.title)+'</strong><small>'+esc(p.village||p.city||'')+(coords(p.lat,p.lon)?'':' • No map location')+'</small>'+(p.price?'<b>'+money(p.price)+'</b>':'')+'</div>'}).join('');
        const count=$('mapCount');count.textContent=String(all.length);count.hidden=!all.length;
      }).catch(function(e){$('mapNote').textContent='Could not load published properties. '+e.message});
    };
    const embeddedSettings=settingsPage;
    settingsPage=function(){embeddedSettings();const panels=document.querySelectorAll('#app .panel');
      if(panels[1])panels[1].innerHTML='<h3>Compatible server required</h3><p>This APK contains the client only. Use an Agent Mart Firms compatible HTTPS API. The current Seller service has a different API and cannot be used as this connection.</p>';
    };
    const embeddedAuth=marketAuthenticate;
    marketAuthenticate=async function(e,side,mode){if(side!=='buyer'){e.preventDefault();toast('Open Seller from the main workspace switch.');return}return embeddedAuth(e,'buyer',mode)};
    const embeddedCall=firmCall;
    firmCall=async function(method,path,body,key){const result=await embeddedCall(method,path,body,key);
      if(path.startsWith('/api/auth/')&&result.user&&result.user.role!=='buyer')throw Error('Use a Buyer account in Buyer tools.');
      if(path.startsWith('/api/auth/')&&result.user&&result.token){Market.catalog=[];Market.inventory=[];Market.requests=[];Market.saved=[];Market.profile={};state.listings=[];}
      if(path==='/api/platform/public-config'&&!Array.isArray(result?.announcements))throw Error('The server returned an incompatible announcements response.');
      if(path.startsWith('/api/market/catalog')&&!Array.isArray(result?.properties))throw Error('The server returned an incompatible property catalogue.');
      if(path==='/api/buyer/dashboard'&&(!Array.isArray(result?.requests)||!Array.isArray(result?.saved)))throw Error('The server returned an incompatible Buyer dashboard.');
      return result;};
    // Research and investment work on the properties sellers have published, never on built-in sample properties.
    const showPublished=function(items){
      publishedMap.clear();items.forEach(function(p){publishedMap.set(p.id,p)});
      marketDemo.properties=items;marketDemo.saved=[];marketDemo.requests=[];Market.requests=[];Market.inventory=items;Market.catalog=items;Market.saved=[];state.listings=items;
    };
    const loadPublishedCatalog=function(){
      request('published',{}).then(function(r){
        showPublished((r.listings||[]).map(function(p){return {id:p.id,title:p.title,type:p.type,purpose:p.purpose||'Sale',price:p.price,area:p.area,unit:p.unit,village:p.village,city:p.city,district:p.district,mandal:p.mandal,facing:p.facing,bhk:p.bedrooms,road:p.road,survey:p.survey,plotCode:p.plotCode,description:p.description,photo:p.photo,lat:p.lat,lon:p.lon,status:'Available',published:true,version:1,views:0,insights:p.insights||{}}}));
        render();
      }).catch(function(e){toast('Could not load published properties. '+e.message)});
    };
    const embeddedStart=startMarketDemo;
    startMarketDemo=function(){embeddedStart('buyer');showPublished([]);render();loadPublishedCatalog()};
    const embeddedAbout=aboutPage;
    aboutPage=function(){embeddedAbout();const notice=document.querySelector('#app .notice');if(notice)notice.textContent='Buyer features from the supplied iSmart Realty Customer 4.5 APK. This workspace runs inside your current app; it does not reuse the APK signing identity. Keep a copy of important device-local records.';};
    const embeddedRender=render;
    render=function(){if(route==='roleEntry'||route==='portal'){route='marketAuth';args={side:'buyer',mode:'login'}}
      if(route==='marketAuth')args.side='buyer';embeddedRender();};
    window.toolsGo=function(routeName){
      if(routeName===route&&Object.keys(args).length===0)return;
      if(routeName==='language'){chooseLanguage43();return}
      if(routeName==='marketAuth'){openRoleAuth('buyer','login');return}
      if(!hasRoleAccount()&&!['firmSettings','about'].includes(routeName)){toast('Sign in or choose Buyer demo first.');return}
      go(routeName);
    };
    startMarketDemo('buyer');
    const demoBar=document.createElement('div');demoBar.id='toolsStatus';
    demoBar.innerHTML='<strong>Buyer tools</strong><span id="toolsMode"></span>';
    document.body.insertBefore(demoBar,document.body.firstChild);
    const refreshMode=()=>{document.getElementById('toolsMode').textContent=Market.demo?'':Market.user?'Connected Buyer account':'Sign in or choose Buyer demo'};
    // The sample workspace labels everything "fictional"; these listings are the sellers' published properties.
    const wording=[['FICTIONAL SAMPLE','PUBLISHED'],['DEMO BUYER • FICTIONAL LISTINGS','PUBLISHED PROPERTIES'],['local / sample','published'],['Sample listings are fictional and their pins are approximate.','Pins are approximate.'],['Sample listings are fictional.','Listings are added by sellers, so verify the details before deciding.']];
    const relabel=()=>{const walker=document.createTreeWalker(document.getElementById('app'),NodeFilter.SHOW_TEXT);let node;
      while(node=walker.nextNode()){let text=node.nodeValue,next=text;for(const [from,to] of wording)next=next.split(from).join(to);if(next!==text)node.nodeValue=next}};
    const addEcButton=()=>{const h=[...document.querySelectorAll('#app h3')].find(x=>x.textContent.trim()==='Search imported CRDA references');const panel=h&&h.closest('.panel');if(!panel||document.getElementById('ecButton'))return;const box=document.createElement('div');box.id='ecButton';box.style.margin='12px 0';const btn=document.createElement('button');btn.type='button';btn.className='btn';btn.style.cssText='width:100%;min-height:46px;font-weight:700';btn.textContent='Get Encumbrance Certificate (EC)';btn.onclick=()=>send('open-ec',{});box.appendChild(btn);panel.after(box)};
    const currentRender=render;render=function(){currentRender();refreshMode();relabel();addEcButton();send('history',{depth:stack.length})};refreshMode();
    send('ready',{});
  `;
  return darkStyles(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob: https:; connect-src https:; base-uri 'none'; form-action 'none'"><style>${assets.css}
    :root{--green:${colors.green};--ink:${colors.ink}}html,body{max-width:100%;overflow-x:hidden}body{padding:0!important;background:${colors.background}!important}
    #header,#nav{display:none!important}#app{padding:16px!important;max-width:1100px;margin:auto;padding-bottom:36px!important;min-width:0}
    #toolsStatus{display:none!important;flex-wrap:wrap;gap:8px;justify-content:space-between;padding:16px;background:${colors.sage};color:${colors.ink};font-size:13px}
    #toolsMenu{margin:12px 16px;background:white;border:1px solid ${colors.line};border-radius:10px;padding:12px}#toolsMenu summary{cursor:pointer;min-height:28px;font-weight:600;color:${colors.ink}}
    .toolsLinks{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;margin-top:12px}.toolsLinks button{white-space:normal;text-align:left;min-height:44px;background:${colors.background};color:${colors.ink};border:1px solid ${colors.line};border-radius:8px;padding:10px;cursor:pointer}
    input,select,textarea{max-width:100%;box-sizing:border-box;font-size:16px!important}button,a{touch-action:manipulation}h1{overflow-wrap:anywhere}.panel{min-width:0}.row{flex-wrap:wrap}#toast{bottom:16px!important}.grid{min-width:0}
    ${webTheme()}
    ${mapTheme()}
    @media(max-width:500px){#app{padding:12px!important}.hero{padding:18px!important}.grid{grid-template-columns:1fr!important}.facts{grid-template-columns:repeat(2,minmax(0,1fr))!important}h1{font-size:28px!important}}
    .mapcredit{flex-wrap:wrap;gap:4px 8px}.mapretry{min-height:32px;padding:4px 10px;border-radius:6px;background:${colors.green};color:white}.mapretry[hidden]{display:none}
    </style></head><body><header id="header"></header><main id="app"></main><nav id="nav"></nav><div id="toast" role="status"></div><script>${script(bootstrap)}</script><script>${script(assets.locales)}</script><script>${script(paddedTiles(assets.script.replace('src="https://tile.openstreetmap.org/', 'data-osm-tile="https://tile.openstreetmap.org/')))}</script><script>${script(adaptation)}</script></body></html>`);
}
