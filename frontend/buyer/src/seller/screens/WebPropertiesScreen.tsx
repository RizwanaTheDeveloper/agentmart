// The Properties screen over the web page (DOM view): its actions operate the page's controls.
import PropertiesScreen from './PropertiesScreen';
import { webPropertyActions } from '../lib/property-actions';

type Props = Omit<React.ComponentProps<typeof PropertiesScreen>, 'actions'> & { run: (script: string) => void };

export default function WebPropertiesScreen({ run, ...rest }: Props) {
  return <PropertiesScreen {...rest} actions={webPropertyActions(run)} />;
}
