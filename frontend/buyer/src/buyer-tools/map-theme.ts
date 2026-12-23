import { colors, gradients, isDarkTheme } from '../palette';

// The soft pastel look for the tools map: rounded frame, gradient price pins, pill controls and a friendly list.
// Built when a tools page opens, so it follows the current light or dark palette.
export const mapTheme = () => {
  const dark = isDarkTheme();
  const tint = dark ? 'hsl(262 30% 20%)' : '#F1EBFE';
  const pink = dark ? 'hsl(318 28% 20%)' : '#FDEAF6';
  const sky = dark ? 'hsl(212 30% 20%)' : '#E6F1FD';
  const glass = dark ? 'rgba(37,29,45,.92)' : 'rgba(255,255,255,.92)';
  const shadow = '0 14px 34px -18px rgba(101,52,220,.45)';
  return `
  #app>.eyebrow{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:${gradients.soft};color:${colors.green};font-size:10px;font-weight:800;letter-spacing:.08em}
  #app>.eyebrow:before{content:"";width:7px;height:7px;border-radius:50%;background:${gradients.primary}}
  #app>.eyebrow+h1{margin:10px 0 4px;background:${gradients.primary};-webkit-background-clip:text;background-clip:text;color:transparent!important;font-weight:850;letter-spacing:-.02em}
  .map{border:3px solid ${colors.surface}!important;border-radius:26px!important;box-shadow:${shadow},0 0 0 1px ${colors.line};background-color:${tint}!important}
  .map:after{content:"";position:absolute;inset:0;border-radius:23px;pointer-events:none;box-shadow:inset 0 0 0 1px rgba(101,52,220,.08),inset 0 -40px 40px -40px rgba(101,52,220,.25);z-index:3}
  .mapcontrols{top:14px!important;right:14px!important;gap:0!important;border-radius:16px;overflow:hidden;box-shadow:${shadow};background:${glass};backdrop-filter:blur(8px)}
  .mapcontrols button{border:0!important;border-radius:0!important;background:transparent!important;color:${colors.green}!important;font-weight:700;box-shadow:none!important;width:42px!important;height:42px!important}
  .mapcontrols button+button{border-top:1px solid ${colors.line}!important}
  .mapcontrols button:active{background:${tint}!important}
  .mapcaption{top:14px!important;left:14px!important;border-radius:999px!important;padding:7px 12px 7px 10px!important;background:${glass}!important;color:${colors.ink};font-weight:650;box-shadow:${shadow};backdrop-filter:blur(8px);display:flex;align-items:center;gap:6px}
  .mapcaption:before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:${gradients.primary};box-shadow:0 0 0 3px rgba(101,52,220,.18)}
  .mapcredit{left:10px!important;right:10px!important;bottom:10px!important;border-radius:999px;background:${glass}!important;padding:5px 12px!important;align-items:center;box-shadow:0 6px 18px -10px rgba(101,52,220,.5)}
  .mapcredit a{color:${colors.muted}}.mapstatus{color:${colors.green};font-weight:700}
  .mapretry{border-radius:999px!important;background:${gradients.primary}!important}
  .mapoverlay button{transform:translate(-50%,calc(-100% - 8px))!important;border:0!important;border-radius:999px!important;min-height:30px!important;padding:6px 12px!important;background:${gradients.primary}!important;color:white!important;font-size:11px!important;font-weight:800!important;box-shadow:0 8px 18px -6px rgba(101,52,220,.6)!important;overflow:visible}
  .mapoverlay button:after{content:"";position:absolute;left:50%;bottom:-5px;width:10px;height:10px;transform:translateX(-50%) rotate(45deg);background:#9A2BCF;border-radius:0 0 3px 0}
  .mapoverlay button:before{content:"";position:absolute;left:50%;bottom:-15px;width:8px;height:8px;transform:translateX(-50%);border-radius:50%;background:${colors.surface};box-shadow:0 0 0 3px #B03BCB,0 0 0 8px rgba(201,35,195,.18);animation:mapPulse 2.2s ease-out infinite}
  .mapoverlay .refpin{background:linear-gradient(105deg,#D8731F,#E8913B)!important;box-shadow:0 8px 18px -6px rgba(232,145,59,.65)!important}
  .mapoverlay .refpin:after{background:#E08530}.mapoverlay .refpin:before{box-shadow:0 0 0 3px #E8913B;animation:none}
  .mapoverlay button:active{filter:brightness(1.08)}
  @keyframes mapPulse{0%{box-shadow:0 0 0 3px #B03BCB,0 0 0 3px rgba(201,35,195,.35)}100%{box-shadow:0 0 0 3px #B03BCB,0 0 0 14px rgba(201,35,195,0)}}
  .crda-map-popup{border-radius:20px!important;padding:16px 16px 14px!important;background:${colors.surface}!important;color:${colors.ink}!important;box-shadow:${shadow},0 0 0 1px ${colors.line}!important;border-top:4px solid transparent;background-image:linear-gradient(${colors.surface},${colors.surface}),${gradients.primary}!important;background-origin:border-box;background-clip:padding-box,border-box}
  .crda-map-popup strong{color:${colors.green};display:block;margin-bottom:4px}.crda-map-popup p{margin:2px 0}.crda-map-popup small{color:${colors.muted}}
  .crda-map-popup>button{border-radius:999px!important;border:0!important;background:${tint}!important;color:${colors.green}!important;font-weight:700;padding:0 12px}
  #mapNote.notice{border-radius:18px;border:0;background:${sky};color:${colors.ink};display:flex;align-items:center;gap:8px}
  #mapNote.notice:before{content:"";flex:none;width:9px;height:9px;border-radius:50%;background:#3B8FE8;box-shadow:0 0 0 4px rgba(59,143,232,.2)}
  #mapList{display:grid;gap:8px;margin-top:10px}
  #mapList .listrow{display:grid;grid-template-columns:36px 1fr auto;align-items:center;gap:2px 12px;padding:10px 12px!important;border:1px solid ${colors.line}!important;border-radius:18px;background:${colors.surface}}
  #mapList .listrow:active{background:${tint}}
  #mapList .listrow i{grid-row:span 2;width:36px;height:36px;border-radius:12px;background:${tint};display:grid;place-items:center}
  #mapList .listrow i:before{content:"";width:12px;height:12px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${gradients.primary}}
  #mapList .listrow.nopin i{background:${pink}}#mapList .listrow.nopin i:before{background:#C9A6D8}
  #mapList .listrow strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #mapList .listrow small{grid-column:2;margin:0!important}
  #mapList .listrow b{grid-row:1/span 2;grid-column:3;padding:5px 10px;border-radius:999px;background:${gradients.soft};color:${colors.green};font-size:12px;white-space:nowrap}
  .panel h3 .mapcount{margin-left:8px;padding:2px 9px;border-radius:999px;background:${gradients.primary};color:white;font-size:11px;vertical-align:2px}
  .maptiles,.mapoverlay{overflow:visible!important;will-change:transform;backface-visibility:hidden}
  .maptiles-ghost{position:absolute;width:100%;height:100%;pointer-events:none;will-change:transform}
  .maptiles-ghost img{position:absolute;width:256px;height:256px;max-width:none}
  .map-dragging .mapoverlay button:before{animation:none}
  .map-dragging .mapcontrols,.map-dragging .mapcaption,.map-dragging .mapcredit{backdrop-filter:none}
  @media(prefers-reduced-motion:reduce){.mapoverlay button:before{animation:none}}
`;
};
