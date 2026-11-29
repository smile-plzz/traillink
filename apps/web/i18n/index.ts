export {
  I18nProvider,
  useI18n,
  translate,
  formatDhakaDateTime,
  formatRelativeAge,
  pickLocalizedField,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  type Locale,
} from './I18nProvider';
export { LanguageSwitcher } from './LanguageSwitcher';
export {
  normalizeSearchText,
  compactSearchText,
  toPhoneticSkeleton,
  searchDestinations,
  type SearchableDestination,
  type SearchMatchResult,
} from './transliteration';
