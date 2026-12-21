import { getAppPrefs } from '../app-preferences';
import { t } from '../i18n';
import { legendLabels, masterPlanStrings } from './translate-page';

// The texts that have a translation in the chosen language (empty for English).
export function masterPlanDictionary() {
  const dictionary: Record<string, string> = {};
  if (getAppPrefs().language === 'en') return dictionary;
  for (const text of [...masterPlanStrings, ...legendLabels]) { const translated = t(text); if (translated !== text) dictionary[text] = translated; }
  return dictionary;
}

