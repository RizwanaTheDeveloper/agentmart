import { Stack } from 'expo-router';
import BuyerNavigation from '../../BuyerNavigation';
import { colors, fonts } from '../../theme';
import { t } from '../../i18n';

export default function BuyerLayout() {
  return <BuyerNavigation><Stack screenOptions={{ headerShown: false, headerTitleStyle: { fontFamily: fonts.heading }, contentStyle: { backgroundColor: colors.background } }}>
    <Stack.Screen name="discover" />
    <Stack.Screen name="saved" />
    <Stack.Screen name="compare" />
    <Stack.Screen name="drafts" />
    <Stack.Screen name="chats" />
    <Stack.Screen name="notifications" />
    <Stack.Screen name="tools" />
    <Stack.Screen name="profile" />
    <Stack.Screen name="master-plan" />
    <Stack.Screen name="property/[id]" options={{ headerShown: true, title: t('Property details'), headerTintColor: colors.green, headerStyle: { backgroundColor: colors.background } }} />
  </Stack></BuyerNavigation>;
}
