// Reports with no web page underneath: Expo Router, React Native and the Seller server's API.
import ReportsScreen from '../../seller/screens/ReportsScreen';
import StudioPage from '../../seller/components/StudioPage';

export default function Reports() {
  return <StudioPage page="Reports">{({ data, theme, language, currency, rates }) => <ReportsScreen data={data} theme={theme} language={language} currency={currency} rates={rates} />}</StudioPage>;
}
