// Last tab: photos, description, contact, the private document checklist and review notes.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { st } from '../../calculators/ui';
import { CHECKS, CHECK_OPTIONS, MAX_PHOTOS, type FormValues } from './values';
import { ChoiceField, Intro, Notice, TextField, asOptions } from './fields';
import { es } from './styles';
import type { usePhotoAdder } from './usePhotoAdder';
import { colors } from '../../theme';

type MediaProps = {
  values: FormValues;
  update: (patch: Partial<FormValues>) => void;
  setCheck: (label: string, status: string) => void;
  removePhoto: (index: number) => void;
  adder: ReturnType<typeof usePhotoAdder>;
  hasVideo: boolean;
};

export function MediaStep({ values, update, setCheck, removePhoto, adder, hasVideo }: MediaProps) {
  const full = values.photos.length >= MAX_PHOTOS;
  return <View style={es.grid}>
    <Intro title="Show it at its best." text="Add photos and a description. Private checklist items stay with your team." />
    <TextField label="Description" value={values.description} onChangeText={description => update({ description })} multiline maxLength={2500} />

    <Pressable accessibilityRole="button" disabled={adder.checking || full} onPress={() => void adder.add()} style={es.button}>
      <Ionicons name="image-outline" size={16} color={colors.green} />
      <Text style={es.buttonText}>{values.photos.length ? 'Add more photos' : 'Upload property photos'}</Text>
    </Pressable>
    <Text style={st.hint}>JPEG, PNG or WebP · select several at once, 1 to {MAX_PHOTOS} photos</Text>
    {adder.checking && <Notice text="Checking photos…" />}
    {adder.issues.map(issue => <Notice key={issue} text={issue} alert />)}
    {!!adder.notice && <Notice text={adder.notice} alert />}
    <PhotoGrid photos={values.photos} onRemove={removePhoto} />
    {hasVideo && <Notice text="This listing has a property video. Video upload is not in the app yet, so change or remove it in Seller Studio on the web." />}

    <TextField label="Seller / business display name" value={values.seller} onChangeText={seller => update({ seller })} />
    <TextField label="Contact mobile (10 digits)" value={values.phone} onChangeText={phone => update({ phone })} required keyboardType="phone-pad" maxLength={10} />

    <Text accessibilityRole="header" style={es.group}>Private document checklist</Text>
    {CHECKS.map(label => (
      <ChoiceField
        key={label}
        label={label}
        value={values.checks[label] || 'Not started'}
        options={asOptions(CHECK_OPTIONS)}
        onChange={status => setCheck(label, status)} />
    ))}
    <TextField label="Private review notes" value={values.privateNotes} onChangeText={privateNotes => update({ privateNotes })} multiline maxLength={3000} />
  </View>;
}

function PhotoGrid({ photos, onRemove }: { photos: string[]; onRemove: (index: number) => void }) {
  if (!photos.length) return null;
  return <View style={es.photoGrid}>
    {photos.map((uri, index) => (
      <View key={`${index}-${uri.length}`} style={es.photo}>
        <Image source={{ uri }} style={es.photoImage} accessibilityLabel={`Property photo ${index + 1}`} />
        {index === 0 && <View style={es.cover}><Text style={es.coverText}>Cover</Text></View>}
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${index + 1}`} onPress={() => onRemove(index)} style={es.photoRemove}>
          <Ionicons name="close" size={16} color="white" />
        </Pressable>
      </View>
    ))}
  </View>;
}
