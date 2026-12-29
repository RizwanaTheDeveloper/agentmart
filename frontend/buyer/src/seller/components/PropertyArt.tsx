// The drawing shown for a property without a photo. The same shapes as PropertyArt in seller/app/ui.tsx.
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

const sets = [['#dce1e6', '#7e8b99', '#b0bccb'], ['#e9e4db', '#ab9277', '#d7c8ac'], ['#dfe8ed', '#8777A4', '#CFC7DD'], ['#e7e2ec', '#95859d', '#ccc3d3']];

export default function PropertyArt({ type = 'Plot', variant = 0 }: { type?: string; variant?: number }) {
  const colors = sets[variant % 4];
  return <Svg width="100%" height="100%" viewBox="0 0 600 320" accessibilityLabel={`${type} illustration, not a property photo`}>
    <Defs><LinearGradient id={'sky' + variant} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={colors[0]} /><Stop offset="1" stopColor="#F4EBFA" /></LinearGradient></Defs>
    <Rect width="600" height="320" fill={`url(#sky${variant})`} />
    <Circle cx="480" cy="65" r="33" fill="#fff" opacity=".65" />
    <Path d="M0 225Q150 160 300 215T600 195V320H0" fill={colors[2]} />
    <Path d="M0 265Q180 220 340 270T600 245V320H0" fill={colors[1]} opacity=".5" />
    {type === 'Plot' || type === 'Farm land' ? <>
      <Path d="m110 220 205-95 192 96-205 102Z" fill="#e0e7ef" stroke="#fff" strokeWidth="4" />
      <Path d="m135 220 180-82 165 83-177 88Z" fill={colors[1]} stroke="#fff" strokeWidth="3" strokeDasharray="10 7" />
      <Path d="m303 149 2 144M165 207l174 88" stroke="#d7dee7" strokeWidth="3" />
      <Path d="m75 244 221 106M330 111l226 111" stroke="#fff" strokeWidth="14" />
      <G fill="#434f5c"><Circle cx="110" cy="132" r="25" /><Circle cx="525" cy="205" r="28" /></G>
      <Path d="M110 147v55m415 20v40" stroke="#4d545c" strokeWidth="7" />
      <Path d="M292 181v-48" stroke="#24303d" strokeWidth="4" />
      <Circle cx="292" cy="125" r="14" fill="#ec916f" />
    </> : <>
      <Path d="m180 237 0-139 128-46 139 63v143l-128 47Z" fill="#f7f4eb" />
      <Path d="m308 52 139 63v143l-128 47-11-14Z" fill={colors[1]} />
      <Path d="m169 99 140-56 150 66-11 17-140-56-129 48Z" fill="#263649" />
      {[0, 1, 2, 3].map(row => [0, 1, 2, 3].map(col => <Path key={row + '-' + col} d={`m${197 + col * 25} ${119 + row * 31 - col * 9} 14-5v21l-14 5Z`} fill="#97a2af" />))}
      {[0, 1, 2].map(row => [0, 1, 2].map(col => <Path key={row + 'r' + col} d={`m${334 + col * 32} ${100 + row * 43 + col * 14} 19 8v25l-19-8Z`} fill="#dadee3" />))}
      <Path d="m263 232 25-9v60l-25-6Z" fill="#dd9e77" />
      <Circle cx="475" cy="220" r="34" fill="#718091" />
      <Path d="M475 241v47" stroke="#4a5562" strokeWidth="7" />
      <Path d="m138 260 182 62 150-57" fill="none" stroke="#fff" strokeWidth="4" />
    </>}
    <SvgText x="22" y="298" fill="#37424e" fontSize="12" letterSpacing="2">PROPERTY ILLUSTRATION</SvgText>
  </Svg>;
}
