// Reports with no web page underneath: Expo Router, React Native and the Seller server's API.
import ReportsScreen from '../../seller/modules/ReportsScreen';
import StudioPage from '../../seller/native/StudioPage';

export default function Reports() {
  return <StudioPage page="Reports">{({ data, theme, language, currency }) => <ReportsScreen data={data} theme={theme} language={language} currency={currency} rates={null} />}</StudioPage>;
}
