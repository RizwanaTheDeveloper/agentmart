
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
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
import PricePrediction from '../../../PricePrediction';
import NearbyLandmarks from '../../../NearbyLandmarks';
import { colors, styles as s, themed } from '../../../theme';
import { t } from '../../../i18n';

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
        `(${p.locality}, ${p.city}) listed on AgentMart. ` +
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
          {t(p.type)} · {p.area} {p.unit} ·{' '}
          {t('{facing} facing', {
            facing: t(p.facing),
          })}{' '}
          ·{' '}
          {t(
            p.purpose === 'Rent'
              ? 'For rent'
              : 'For sale',
          )}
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

        {/* Nearby landmarks */}

        {/* Pull the Contact the seller card closer (the page adds a 12-14px gap between cards). */}
        <View style={{ marginBottom: -10 }}>
          <NearbyLandmarks property={p} />
        </View>

        {/* Property description */}

        {!!p.description?.trim() && (
          <Text style={s.subtitle}>
            {p.description}
          </Text>
        )}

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

          {/* Existing chat */}

          {store.enquiries.some(
            e => e.propertyId === p.id,
          ) && (
            <Primary
              label={t('Open existing chat')}
              onPress={() =>
                router.push({
                  pathname: '/chats',
                  params: {
                    id: store.enquiries.find(
                      e => e.propertyId === p.id,
                    )!.id,
                  },
                })
              }
            />
          )}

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
              { backgroundColor: colors.green, boxShadow: '0 6px 16px rgba(22,117,111,0.28)' },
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

          <View style={cc.divider} />

          {/* Enquiry message */}

          <Text style={s.filterLabel}>
            {t('Your message')}
          </Text>

          <TextInput
            accessibilityLabel="Your questions"
            placeholder={t(
              'Ask about documents or the property…',
            )}
            placeholderTextColor={colors.muted}
            value={message}
            onChangeText={value => {
              setMessage(value);
              requestId.current = '';
            }}
            editable={!sending}
            multiline
            maxLength={2000}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            style={[
              s.message,
              cc.input,
              focus && cc.inputOn,
            ]}
          />

          {/* Start chat */}

          <Primary
            label={
              store.live
                ? sending
                  ? t('Sending...')
                  : signedIn
                    ? t('Start chat with seller')
                    : t('Send enquiry to seller')
                : t('Demo enquiries cannot be sent')
            }
            disabled={
              !store.live ||
              sending ||
              !store.ready ||
              (signedIn && !message.trim())
            }
            onPress={() => {
              if (signedIn) {
                void send();
              } else {
                router.push({
                  pathname: '/login',
                  params: {
                    workspace: 'buyer',
                    mode: 'login',
                  },
                });
              }
            }}
          />

          {/* Error message */}

          {!!error && (
            <Text
              accessibilityRole="alert"
              style={s.subtitle}
            >
              {error}
            </Text>
          )}

          {/* Save enquiry draft */}

          <Primary
            label={t('Save enquiry draft')}
            disabled={
              sending ||
              !store.ready ||
              !message.trim()
            }
            onPress={async () => {
              setSending(true);
              setError('');

              try {
                await store.addDraft(
                  p.id,
                  message,
                );

                setMessage('');
                router.navigate('/drafts');
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setSending(false);
              }
            }}
          />
        </View>

        {/* Property verification disclaimer */}

        <Text style={s.location}>
          {store.live
            ? p.photo
              ? t(
                  'Seller-supplied photograph. Publication does not establish ownership or legal verification.',
                )
              : t(
                  'Illustrations are not property photographs. Publication does not establish ownership or legal verification.',
                )
            : t(
                'Fictional listing for preview. Illustrations are not photographs. No availability, ownership or legal verification is implied.',
              )}
        </Text>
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
