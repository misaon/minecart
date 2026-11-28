import type { Language } from '../progression/save';
import { cs } from './cs';
import { en } from './en';

export type TranslationKey = keyof typeof cs;

const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { cs, en };

let current: Language = 'cs';

export function detectLanguage(): Language {
  const preferred = navigator.language.toLowerCase();
  return preferred.startsWith('cs') || preferred.startsWith('sk') ? 'cs' : 'en';
}

export function setLanguage(language: Language): void {
  current = language;
  document.documentElement.lang = language;
}

export const getLanguage = (): Language => current;

export const t = (key: TranslationKey): string => DICTIONARIES[current][key];

export const formatMeters = (distance: number): string =>
  `${Math.floor(distance).toLocaleString(current)} ${t('common.meters')}`;
