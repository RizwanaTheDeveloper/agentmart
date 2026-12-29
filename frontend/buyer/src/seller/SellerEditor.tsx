// The property editor in the native seller app: four tabs (basic, location, details, media) that save through the same
// 'save' action as the web Seller Studio. Video upload is not here yet (see the report); the existing video is kept as it is.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { CalculatorScreen } from '../calculators/CalculatorScreen';
import { Segment } from '../calculators/ui';
import { Primary } from '../components';
import { colors, styles as s } from '../theme';
import type { Perform, SellerRecord, SellerWorkspace } from './workspace';
import { BasicStep } from './editor/BasicStep';
import { DetailsStep } from './editor/DetailsStep';
import { buildDraft } from './editor/draft';
import { es } from './editor/styles';
import { LocationStep } from './editor/LocationStep';
import { MediaStep } from './editor/MediaStep';
import { Notice } from './editor/fields';
import { useEditorForm } from './editor/useEditorForm';
import { usePhotoAdder } from './editor/usePhotoAdder';
import { firstProblem } from './editor/validate';
import { TAB_OPTIONS, TAB_ORDER, type Tab } from './editor/values';

export default function SellerEditor({ property, workspace, perform, onClose }: { property?: SellerRecord; workspace: SellerWorkspace; perform: Perform; onClose: () => void }) {
  const { values, update, setCheck, addPhotos, removePhoto } = useEditorForm(property, workspace);
  const adder = usePhotoAdder({ photos: values.photos, onAdd: addPhotos, perform });
  const [tab, setTab] = useState<Tab>('basic');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const index = TAB_ORDER.indexOf(tab);
  const last = index === TAB_ORDER.length - 1;

  async function save() {
    const problem = firstProblem(values);
    if (problem) { setTab(problem.tab); setError(problem.message); return; }
    if (adder.checking) { setTab('media'); setError('Wait for the photo check to finish.'); return; }
    setSaving(true);
    setError('');
    try {
      await perform('save', {
        kind: 'property',
        data: buildDraft(values, property, workspace),
        id: property?.id,
        version: property?.version,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The property could not be saved. Try again.');
      return;
    } finally {
      setSaving(false);
    }
    onClose();
  }

  return <View style={s.screen}>
    <SafeAreaView edges={['top']}>
      <View style={es.header}>
        <View style={es.flex}>
          <Text style={es.kicker}>SELLER STUDIO</Text>
          <Text accessibilityRole="header" style={es.title}>{property ? 'Edit property' : 'Let’s list your property'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={es.close}>
          <Ionicons name="close" size={22} color={colors.ink} />
        </Pressable>
      </View>
    </SafeAreaView>
    <View style={es.tabs}>
      <Segment options={TAB_OPTIONS} value={tab} onChange={setTab} />
    </View>

    <CalculatorScreen>
      {tab === 'basic' && <BasicStep values={values} update={update} />}
      {tab === 'location' && <LocationStep values={values} update={update} />}
      {tab === 'details' && <DetailsStep values={values} update={update} />}
      {tab === 'media' && (
        <MediaStep
          values={values}
          update={update}
          setCheck={setCheck}
          removePhoto={removePhoto}
          adder={adder}
          hasVideo={!!property?.video} />
      )}
      {!!error && <Notice text={error} alert />}
      <View style={es.footer}>
        {index > 0 && (
          <Pressable accessibilityRole="button" onPress={() => setTab(TAB_ORDER[index - 1])} style={es.back}>
            <Text style={es.backText}>Back</Text>
          </Pressable>
        )}
        <View style={es.flex}>
          {last
            ? <Primary label={saving ? 'Saving…' : 'Save private listing'} disabled={saving} onPress={() => void save()} />
            : <Primary label="Continue" onPress={() => setTab(TAB_ORDER[index + 1])} />}
        </View>
      </View>
    </CalculatorScreen>
  </View>;
}
