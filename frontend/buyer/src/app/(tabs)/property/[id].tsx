import { gradients } from '../../../palette';

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';

import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { buyerApi } from '../../../api';
import { WatchVideoButton } from '../../../PropertyVideos';
import { hasValue } from '../../../../../shared/property-fields';
import { AppText as Text } from '../../../AppText';

import {
  Empty,
  Primary,
  PropertyArt,
  Screen,
  money,
} from '../../../components';

import { useAuth } from '../../../auth/AuthProvider';
import { useBuyer } from '../../../state';
import PropertyFacts from '../../../PropertyFacts';
import CurrencyConverter from '../../../CurrencyConverter';
import PricePrediction from '../../../PricePrediction';
import NearbyLandmarks from '../../../NearbyLandmarks';
import { colors, styles as s, themed } from '../../../theme';
import { t } from '../../../i18n';
import OriginalDocuments from '../../../OriginalDocuments';

export default function PropertyDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const store = useBuyer();
  const account = useAuth();

  const signedIn =
    !!store.session ||
    !!account.session ||
    account.restoring;

  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [focus, setFocus] = useState(false);

  const requestId = useRef('');

  const { width } = useWindowDimensions();

  const p = store.listings.find(p => p.id === id);

  const viewToken = store.session?.token;
  useEffect(() => {
    if (p?.id && viewToken) void buyerApi('property-interest', { method: 'POST', token: viewToken, body: { propertyId: p.id } }).catch(() => undefined);
  }, [p?.id, viewToken]);

  // WhatsApp seller contact
  async function whatsapp() {
    if (!p) return;

    setError('');

    try {
      const active = await store.ensureSession();

      if (!active) {
        router.push({
          pathname: '/login',
          params: {
            workspace: 'buyer',
            mode: 'login',
          },
        });

        return;
      }

      const contact = await buyerApi<{
        seller: string;
        phone: string;
      }>(
        `contact?id=${encodeURIComponent(p.id)}`,
        {
          token: active.token,
        },
      );

      const text =
        `Hello${contact.seller ? ` ${contact.seller}` : ''}, ` +
        `I am interested in "${p.title}" ` +
        `(${p.locality}, ${p.city}) listed on iSmart Realty. ` +
        `Please share more details.`;

      await Linking.openURL(
        `https://wa.me/91${contact.phone}?text=${encodeURIComponent(text)}`,
      );
    } catch (e) {
      setError(
        (e as Error).message ||
          t('Could not open WhatsApp.'),
      );
    }
  }

  // Send property enquiry
  async function send() {
    if (sending || !p) return;

    setSending(true);
    setError('');

    requestId.current ||=
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    try {
      const chatId = await store.sendEnquiry(
        p.id,
        message,
        requestId.current,
      );

      setMessage('');
      requestId.current = '';

      router.push({
        pathname: '/chats',
        params: {
          id: chatId,
        },
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  // Property not found
  if (!p) {
    return (
      <Screen>
        <Empty
          title={t('Property not found.')}
          message={t(
            'Return to Discover to explore available properties.',
          )}
        />
      </Screen>
    );
  }

  const saved = store.saved.includes(p.id);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : 'height'
      }
    >
      <Screen>
        {/* Property publication status */}

        <Text style={s.eyebrow}>
          {store.live
            ? t('PUBLISHED PROPERTY')
            : t('FICTIONAL SAMPLE LISTING')}
        </Text>

        {/* Property image */}

        <View
          style={{
            height: Math.round(
              Math.min(
                340,
                Math.max(180, width * 0.55),
              ),
            ),
            borderRadius: 14,
            overflow: 'hidden',
          }}
        >
          {p.photo ? (
            <Image
              source={{ uri: p.photo }}
              accessibilityLabel={p.title}
              style={{
                width: '100%',
                height: '100%',
              }}
              resizeMode="cover"
            />
          ) : (
            <PropertyArt property={p} />
          )}
        </View>

        <WatchVideoButton property={p} />

        {/* Property location */}

        <Text style={s.location}>
          {p.locality}, {p.city}
        </Text>

        {/* Property title */}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text
            accessibilityRole="header"
            style={[s.title, { flex: 1, minWidth: 0 }]}
          >
            {p.title}
          </Text>

          {/* Save to shortlist */}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${saved ? 'Unsave' : 'Save'} ${p.title}`}
            accessibilityState={{
              selected: saved,
              disabled: !store.ready,
            }}
            disabled={!store.ready}
            onPress={() => store.save(p.id)}
            hitSlop={8}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}
          >
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={26}
              color={saved ? colors.saved : colors.muted}
            />
          </Pressable>
        </View>

        {/* Property price */}

        <View style={s.row}>
          <Text style={s.price}>
            {money(p.price)}
          </Text>

          {p.purpose === 'Rent' && (
            <Text style={s.location}>
              {t('per month')}
            </Text>
          )}
        </View>

        {/* Property information */}

        <Text style={s.facts}>
          {[t(p.type), `${p.area} ${p.unit}`, hasValue(p.facing) ? t('{facing} facing', { facing: t(p.facing as string) }) : '', t(p.purpose === 'Rent' ? 'For rent' : 'For sale')].filter(Boolean).join(' · ')}
        </Text>

        {/* Property facts */}

        <PropertyFacts property={p} />

        {/* Nixtla AI price prediction */}
        {/* Display only for sale properties */}

        {p.purpose !== 'Rent' && (
          <View style={{ marginBottom: -12 }}>
            <PricePrediction
              key={p.id}
              property={p}
              token={store.session?.token}
            />
          </View>
        )}

        {/* Property calculators: opened with this listing's figures filled in (editable there; the listing is never changed) */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {([['emi', 'Loan EMI', 'card-outline'], ['price', 'Property price', 'pricetag-outline'], ['cost', 'Purchase cost', 'wallet-outline'], ['yield', 'Rental yield', 'trending-up-outline']] as const).map(([tool, label, icon]) => <Pressable key={tool} accessibilityRole="button" accessibilityLabel={`${t(label)} ${t('calculator')}`} onPress={() => router.push({ pathname: '/calculators', params: { tool, price: String(p.price), area: String(p.area), unit: p.unit, purpose: p.purpose } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}><Ionicons name={icon} size={16} color={colors.green} /><Text style={{ fontWeight: '600', color: colors.ink, fontSize: 13 }}>{t(label)}</Text></Pressable>)}
        </View>

        {/* Currency converter: the price in other currencies, for buyers paying from abroad */}
        <CurrencyConverter key={`currency-${p.id}`} amountInr={p.price} />

        {/* Nearby landmarks */}

        {/* Pull the Contact the seller card closer (the page adds a 12-14px gap between cards). */}
        <View style={{ marginBottom: -10 }}>
          <NearbyLandmarks property={p} />
        </View>

        {/* Property highlights */}

        {p.highlights.length > 0 && (
          <View style={{ gap: 10 }}>
            {p.highlights.map(text => (
              <Text
                key={text}
                style={s.subtitle}
              >
                ✓ {text}
              </Text>
            ))}
          </View>
        )}


        {/* Seller contact section */}

        <View style={s.panel}>
          <Text style={s.heading}>
            {t('Contact the seller')}
          </Text>

          <View style={cc.card}>
            <View style={cc.avatar}>
              <Text style={cc.initial}>
                {(p.seller || 'S')
                  .trim()
                  .charAt(0)
                  .toUpperCase()}
              </Text>
            </View>

            <View
              style={{
                flex: 1,
                gap: 2,
              }}
            >
              <Text style={cc.name}>
                {p.seller || t('Seller')}
              </Text>

              <View style={cc.pill}>
                <Ionicons
                  name="call"
                  size={12}
                  color={colors.green}
                />

                <Text style={cc.pillText}>
                  {p.contact
                    ? p.contact.replace(/X/g, '•')
                    : t('Mobile number not provided')}
                </Text>
              </View>
            </View>
          </View>

          <OriginalDocuments propertyId={p.id} />

          {/* Chat button: opens the Chats screen (the existing conversation for this property, if there is one) */}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Chat')}
            onPress={() => {
              if (!signedIn) {
                router.push({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } });
                return;
              }
              // This property's conversation if there is one, otherwise a new chat with its seller.
              const existing = store.enquiries.find(e => e.propertyId === p.id);
              if (existing) router.push({ pathname: '/chats', params: { id: existing.id } });
              else router.push({ pathname: '/chats', params: { propertyId: p.id } });
            }}
            style={({ pressed }) => [
              cc.whatsapp,
              { backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 6px 16px rgba(101,52,220,0.28)' },
              pressed && cc.pressed,
            ]}
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={20}
              color="white"
            />

            <Text style={cc.whatsappText}>
              {t('Chat')}
            </Text>
          </Pressable>

        </View>

      </Screen>
    </KeyboardAvoidingView>
  );
}

const cc = themed(() =>
  StyleSheet.create({
    whatsapp: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      minHeight: 52,
      borderRadius: 14,
      backgroundColor: '#1FA855',
      paddingHorizontal: 18,
      boxShadow:
        '0 6px 16px rgba(31,168,85,0.30)',
    },

    whatsappText: {
      color: 'white',
      fontSize: 16,
      fontWeight: '700',
    },

    pressed: {
      opacity: 0.88,
      transform: [{ scale: 0.98 }],
    },

    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      padding: 14,
      boxShadow:
        '0 4px 14px rgba(15,23,42,0.07)',
    },

    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.deep,
      alignItems: 'center',
      justifyContent: 'center',
    },

    initial: {
      color: 'white',
      fontSize: 20,
      fontWeight: '700',
    },

    name: {
      color: colors.ink,
      fontSize: 17,
      fontWeight: '700',
    },

    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      backgroundColor: colors.soft,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      marginTop: 4,
    },

    pillText: {
      color: colors.ink,
      fontSize: 13,
      fontWeight: '600',
      letterSpacing: 1,
    },

    divider: {
      height: 1,
      backgroundColor: colors.line,
      marginVertical: 4,
    },

    input: {
      borderRadius: 14,
      backgroundColor: '#fbfcfe',
    },

    inputOn: {
      borderColor: colors.green,
      backgroundColor: colors.surface,
      boxShadow:
        '0 0 0 0 3px rgba(29,95,214,0.15)',
    },
  }),
);
