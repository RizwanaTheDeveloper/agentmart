// The property's coordinates: fill them from the phone's GPS or type them, then the seller confirms the pin.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { st } from '../../calculators/ui';
import { colors } from '../../theme';
import { TextField } from './fields';
import { readDevicePosition } from './gps';
import { es } from './styles';
import type { StepProps } from './BasicStep';

export function GeoBox({ values, update }: StepProps) {
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState('');
  const { geo } = values;
  const hasPin = geo.lat !== '' && geo.lon !== '';

  async function readFromGps() {
    setLocating(true);
    setNote('Requesting device location…');
    try {
      const found = await readDevicePosition();
      update({ geo: { lat: String(found.lat), lon: String(found.lon), source: 'GPS', accuracy: found.accuracy }, geoConfirmed: false });
      setNote('Review and confirm the pin below.');
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Could not obtain your location.');
    } finally {
      setLocating(false);
    }
  }

  // Typing a coordinate means the pin is no longer the one the seller confirmed.
  const setCoordinate = (field: 'lat' | 'lon', value: string) => {
    update({ geo: { ...geo, [field]: value, source: 'Manual', accuracy: null }, geoConfirmed: false });
  };

  return <View style={es.geoBox}>
    <Text style={es.sectionTitle}>Property geotag</Text>
    <Pressable accessibilityRole="button" disabled={locating} onPress={() => void readFromGps()} style={es.button}>
      <Ionicons name="locate-outline" size={16} color={colors.green} />
      <Text style={es.buttonText}>{locating ? 'Finding…' : 'Use GPS'}</Text>
    </Pressable>
    <View style={es.row}>
      <View style={es.flex}><TextField label="Latitude" value={geo.lat} onChangeText={lat => setCoordinate('lat', lat)} keyboardType="decimal-pad" /></View>
      <View style={es.flex}><TextField label="Longitude" value={geo.lon} onChangeText={lon => setCoordinate('lon', lon)} keyboardType="decimal-pad" /></View>
    </View>
    {hasPin && <>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: values.geoConfirmed }}
        onPress={() => update({ geoConfirmed: !values.geoConfirmed })}
        style={es.check}>
        <View style={[es.checkBox, values.geoConfirmed && es.checkBoxOn]}>
          {values.geoConfirmed && <Ionicons name="checkmark" size={15} color="white" />}
        </View>
        <Text style={es.checkText}>I confirm this pin marks the property and may be shown in the listing.</Text>
      </Pressable>
      <Text style={st.hint}>{`Source: ${geo.source}${geo.accuracy !== null ? ` · Accuracy ±${Math.round(geo.accuracy)} m` : ''}`}</Text>
    </>}
    {!!note && <Text accessibilityRole="status" style={es.notice}>{note}</Text>}
  </View>;
}
