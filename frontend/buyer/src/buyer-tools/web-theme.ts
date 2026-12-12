import { colors } from '../theme';
import fontData from './theme-fonts.json';

const faces = [
  ['AgentMartBody', 400, 'DMSans-Regular.ttf'], ['AgentMartBody', 600, 'DMSans-SemiBold.ttf'],
  ['AgentMartBody', 700, 'DMSans-Bold.ttf'], ['AgentMartHeading', 700, 'Manrope-Bold.ttf'],
  ['AgentMartHeading', 800, 'Manrope-ExtraBold.ttf'],
] as const;

// Presentation only: the APK reference assets and feature behavior stay intact.
const fonts = faces.map(([family, weight, file]) => `@font-face{font-family:${family};font-weight:${weight};font-style:normal;src:url(data:font/ttf;base64,${fontData[file]}) format('truetype');font-display:swap}`).join('');
// Built when a tools page opens, so it uses the current light or dark palette.
export const webTheme = () => fonts + `
  :root{--navy:${colors.deep};--teal:${colors.green};--ink:${colors.ink};--muted:${colors.muted};--line:${colors.line};--bg:${colors.background};--gold:${colors.peach}}
  body{font-family:AgentMartBody,system-ui,sans-serif!important;color:${colors.ink};background:${colors.background}!important}
  h1,h2,h3,h4,.price{font-family:AgentMartHeading,system-ui,sans-serif}
  h1,h2,h3,h4{color:${colors.ink}}a,.textaction,.classicstatus button,.classiccardlinks button,.classicfoot button{color:${colors.green}}
  .hero,.classicintro{background:${colors.sage};color:${colors.green};border-radius:18px}
  .hero h1,.classicintro h1{color:${colors.deep}}.hero p,.classicintro p{color:#797384}
  .hero .eyebrow,.classicintro .eyebrow,.classicintro em{color:${colors.green}}
  .hero:after,.classicintro:after{border-color:#29263708}
  .btn,.chip.active{background:${colors.green};color:white;border-color:${colors.green};border-radius:9px}
  .classicintro .btn{background:${colors.green};color:white}.classicintro .textaction{color:${colors.green}}
  .btn.secondary,.btn.outline,.btn.white{background:white;color:${colors.green};border:1px solid ${colors.line}}
  .btn.danger{color:#a33e3e;background:#fff2ee;border-color:#edc9c0}
  .chip,.panel,details,.classiccard,.marketcard,.interestcard,.interestcounts>div,.classicsearch,input,select,textarea{border-color:${colors.line};border-radius:10px}
  .classiccard,.marketcard,.interestcard{background:white;box-shadow:0 4px 18px #1a293a06}
  .classictools>button,.classicdetailtools button,.intereststage,.interestprogress,.bubble.mine{background:${colors.soft};color:${colors.green};border-color:${colors.line}}
  .savefloat,.categoryline,.classiccard .categoryline,.classiccard .price,.classicfoot b{color:${colors.green}}
  .notice.blue{background:#EFE8F5;color:#4A4658;border-color:#E2D8EC}
  .tag.amber{background:#f7e6d8;color:#78543e}.tag.gray{background:#EFE8F5;color:#797384}
  .muted,small,.classiccard .cardbody>small,.classicstatus span,.classicstatus small,.classicfoot,.interestcard p,.interestcard small,.interestcounts small,.sectionhead small{color:${colors.muted}}
  .classiccardlinks{border-color:${colors.line}}input:focus,textarea:focus,select:focus{border-color:#797384;box-shadow:0 0 0 3px #29263712}
  .searchline input{flex:1;min-width:0}.searchline button{flex-shrink:0;white-space:nowrap;min-width:72px}
  button:focus-visible,a:focus-visible{outline:3px solid ${colors.green};outline-offset:3px}
  button,.btn,a.btn{transition:box-shadow .15s ease,filter .15s ease,background-color .15s ease,transform .1s ease}button.btn:not(:disabled):hover,.btn:hover,a.btn:hover{filter:brightness(1.1);box-shadow:0 4px 14px rgba(11,31,92,.2)}button:not(:disabled):active{transform:scale(.98)}button:disabled:hover{filter:none;box-shadow:none}.classiccard:hover,.marketcard:hover,.interestcard:hover{box-shadow:0 8px 24px rgba(11,31,92,.14)}
  .rolebadge,.bigavatar,.langsheet43>button.selected{background:${colors.soft};color:${colors.green};border-color:#A39DB3}
  .langbackdrop43{background:#1a293a80}.langsheet43{box-shadow:0 12px 60px #1a293a30}
  .mapbutton,.geodrag44{background:${colors.green};color:white}
  .panel,details,.classiccard,.marketcard,.interestcard,.interestcounts>div{border-radius:14px;box-shadow:0 2px 8px rgba(40,32,55,.025)}
  .panel,.classiccard .cardbody,.marketcard .cardbody,.interestcard{padding:16px}
  .btn,.chip{border-radius:10px;min-height:44px;font-size:13px}
  .classiccard h3,.marketcard h3,.interestcard h3{font-size:16px;line-height:1.5}
  .classiccard .price,.marketcard .price{font-size:20px}
  input,select,textarea{font-size:16px;min-height:44px}
  input:focus,textarea:focus,select:focus{border-color:${colors.green};box-shadow:0 0 0 3px rgba(120, 84, 183,.12)}
  .classiccard:hover,.marketcard:hover,.interestcard:hover{box-shadow:0 4px 14px rgba(40,32,55,.06)}
  @media(max-width:600px){.panel,.classiccard .cardbody,.marketcard .cardbody,.interestcard{padding:14px}.panel,details,.classiccard,.marketcard,.interestcard,.interestcounts>div{border-radius:12px}}
  @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
`;
