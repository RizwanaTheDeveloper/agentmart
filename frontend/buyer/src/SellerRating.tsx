import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { buyerApi } from './api';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { useBuyer } from './state';
import { colors, themed } from './theme';
import { watchVisits } from './visits';

// The seller's average rating from buyers who visited. Nothing shows until there is at least one.
export default function SellerRating({ propertyId }: { propertyId: string }) {
  const token = useBuyer().session?.token;
  const [rating, setRating] = useState<{ count: number; average: number } | null>(null);
  useEffect(() => {
    if (!token) return;
    let active = true;
    const read = () => void buyerApi<{ count: number; average: number }>(`seller-rating?propertyId=${encodeURIComponent(propertyId)}`, { token })
      .then(data => { if (active) setRating(data); }).catch(() => undefined);
    read();
    const stop = watchVisits(read);
    return () => { active = false; stop(); };
  }, [propertyId, token]);
  if (!rating?.count) return null;
  return <View accessible accessibilityLabel={t('Seller rating {average} out of 5 from {count} buyers', { average: rating.average, count: rating.count })} style={st.row}>
    <Ionicons name="star" size={15} color="#F2A516" />
    <Text style={st.text}>{rating.average.toFixed(1)} ({rating.count})</Text>
  </View>;
}

const st = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  text: { color: colors.ink, fontSize: 13, fontWeight: '700' },
}));
