import Svg, { Circle, Path } from 'react-native-svg';

// The gold coin shown wherever coins appear.
export default function CoinIcon({ size = 18 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx="12" cy="12" r="11" fill="#F6B93B" stroke="#C98A0C" strokeWidth="1.5" />
    <Circle cx="12" cy="12" r="7.5" fill="#FFD66B" stroke="#C98A0C" strokeWidth="1" />
    <Path d="M12 7.2l1.45 3 3.3.45-2.4 2.3.6 3.25L12 14.65 9.05 16.2l.6-3.25-2.4-2.3 3.3-.45z" fill="#C98A0C" />
  </Svg>;
}
