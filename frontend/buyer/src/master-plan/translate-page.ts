
// The CRDA master plan map is a web page with its own English text. These are the texts it shows; each is looked up in the
// app's language dictionary and the page translates itself (see pageTranslator). A key ending in a space is a label that is
// followed by a value ("CRDA plot code: P12"); {status} stands for a value inside a sentence.
export const masterPlanStrings = [
  'Find plot', 'Reset map', 'Loading master plan map...', 'Master plan layers', 'Overlay', 'Refresh layers', 'Selected plot / location',
  'Search a plot code or click the map to inspect the selected layers.', 'Source legend', 'CRDA plot code', 'Enter exact CRDA plot code',
  'Overlay opacity', 'CRDA master plan map', 'Legend unavailable for this layer.', 'No planning layers selected.', 'Search a plot code or click the map.',
  'Plot code', 'Plot number', 'Village', 'LPS village', 'Plot category', 'Township', 'Sector', 'Colony', 'Block', 'Previous plot code', 'Survey number',
  'Area (sq yd)', 'Area (sq m)', 'Land-use code', 'Land use', 'Zoning', 'Zone', 'GIS land use', 'GIS zone', 'Road width (m)', 'Road name', 'Road class',
  'Road width (source units)', 'Category', 'FSI', 'Area (acres)', 'No public attributes supplied.', 'Retrieved ', 'Only the first 10 matches are shown.',
  'Checking APCRDA...', 'Looking up CRDA plot...', 'No plot with that code was found. Check your allotment letter or the seller-supplied code.',
  'No matching public feature was returned. This does not establish approval status or ownership.', 'No exact match. Showing plots whose code contains what you typed.',
  'CRDA plot code: ', 'No CRDA plot number is mapped at this location.', 'Source: public APCRDA GIS', 'Could not display this location. Please try again.',
  'CRDA plot lookup is unavailable. Click again to retry.', 'Plot boundaries', 'Master plan trunk roads', 'Planning boundary', 'Industrial area', 'R5 land',
  'Map library could not load. Check your connection and reopen this page.', 'Map library unavailable. Check your connection and reopen this page.',
  'The source timed out. Try again.', 'APCRDA source is unavailable (HTTP {status}). Try again.', 'The source response is too large. Narrow your search.',
  'APCRDA returned an unreadable response. Try again.', 'This APCRDA source requires authorization. No private GIS services are accessed.',
  'APCRDA could not complete this query. Try again.', 'Choose a supported planning layer.',
  'Enter a plot code such as 13-535-2974-11-C18 (letters, numbers and hyphens).', 'Choose valid map coordinates.', 'The source returned an unexpected map format.',
];

// The zone names in the APCRDA map legend (they come from the government server, so the page translates them as they appear).
export const legendLabels = ["SU2 - Road Network","S1-Government zone","SC1a-Mixed Use","SC1b - Mixed Use","SP1- Passive Zone","SP2- Active Zone","SP3-Protected Zone","SR2 Low Density Housing","SR4 - High Density Private","SS1 - Government Zone","SS2a- Education Zone","SS2b Cultural Zone","SS2c Health Zone","SS3 - Special Zone","SU1-Reserve Zone","Burial Ground","C1 -Mixed use zone","C2- General commercial zone","C3-Neighbourhood centre zone","C4-Town centre zone","C5-Regional centre zone","C6-Central business district zone","Commercial Vacant","I1-Business park zone","I2-Logistics zone","I3-Non polluting industry zone","P1-Passive zone","P2-Active zone","P3-Protected zone","P3-Protected zone Hills","PGN-G","PGN-V","R1-Village planning zone","R2-Low density zone","R3-Medium to high density zone","R4-High density zone","RAA","Residential Vacant","S2-Education zone","S3-Special zone","U1-Reserve zone","U2- Road reserve zone","Arterial/Major Arterial Road","Sub Arterial Road"];

// Runs inside the map page: translates its text and placeholders now and whenever the page changes them.
export const pageTranslator = String.raw`(function(D){
  var keys=Object.keys(D);if(!keys.length)return;
  var prefixes=keys.filter(function(k){return /\s$/.test(k)}).sort(function(a,b){return b.length-a.length});
  var patterns=keys.filter(function(k){return /\{\w+\}/.test(k)}).map(function(k){
    var names=[],source=k.split(/(\{\w+\})/).map(function(p){var m=/^\{(\w+)\}$/.exec(p);if(m){names.push(m[1]);return '(.+?)'}return p.replace(/[.*+?^$()|\[\]\\{}]/g,'\\$&')}).join('');
    return {re:new RegExp('^'+source+'$'),out:D[k],names:names}}).sort(function(a,b){return b.re.source.length-a.re.source.length});
  var memo={},count=0;
  function tr(s){var k='='+s;if(!(k in memo)){if(++count>3000){memo={};count=0}memo[k]=find(s)}return memo[k]}
  window.STUDIO_TR=tr;
  function find(s){
    var t=s.replace(/\s+/g,' ').trim();if(!t)return s;
    var r=Object.prototype.hasOwnProperty.call(D,t)?D[t]:undefined;
    if(r===undefined)for(var i=0;i<patterns.length;i++){var m=patterns[i].re.exec(t);if(m){r=patterns[i].out;patterns[i].names.forEach(function(n,j){r=r.replace('{'+n+'}',function(){var w=m[j+1],all=w.split(', ');return all.every(function(q){return Object.prototype.hasOwnProperty.call(D,q)})?all.map(function(q){return D[q]}).join(', '):w})});break}}
    if(r!==undefined){var a=s.length-s.trimStart().length,b=s.trimEnd().length;return s.slice(0,a)+r+s.slice(b)}
    for(var p=0;p<prefixes.length;p++)if(s.indexOf(prefixes[p])===0)return D[prefixes[p]]+s.slice(prefixes[p].length);
    if(s.indexOf(' · ')>0)return s.split(' · ').map(find).join(' · ');
    return s;
  }
  var attrs=['placeholder','aria-label','title','alt'];
  function walk(root){
    if(root.nodeType===3){if(root.parentNode&&/^(SCRIPT|STYLE)$/.test(root.parentNode.tagName))return;var v=root.nodeValue,n=tr(v);if(n!==v)root.nodeValue=n;return}
    if(root.nodeType!==1||/^(SCRIPT|STYLE)$/.test(root.tagName))return;
    attrs.forEach(function(a){var v=root.getAttribute(a);if(v){var n=tr(v);if(n!==v)root.setAttribute(a,n)}});
    for(var c=root.firstChild;c;c=c.nextSibling)walk(c);
  }
  walk(document.body);
  // Text drawn on a canvas (the plan editor's room names and hints).
  var C=window.CanvasRenderingContext2D&&CanvasRenderingContext2D.prototype;
  if(C)['fillText','strokeText','measureText'].forEach(function(f){var o=C[f];C[f]=function(s){var a=[].slice.call(arguments);a[0]=tr(String(s));return o.apply(this,a)}});
  new MutationObserver(function(records){records.forEach(function(r){if(r.type==='childList')r.addedNodes.forEach(walk);else walk(r.target)})}).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
})`;
