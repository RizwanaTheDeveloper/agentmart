// Calculator with no web page underneath. It saves and sends nothing; the arithmetic is shared with the website.
import CalculatorScreen from '../../seller/screens/CalculatorScreen';
import StudioPage from '../../seller/components/StudioPage';

export default function Calculator() {
  return <StudioPage page="Calculator">{({ data, theme, language }) => <CalculatorScreen userId={data.user.userId || ''} theme={theme} language={language} />}</StudioPage>;
}
