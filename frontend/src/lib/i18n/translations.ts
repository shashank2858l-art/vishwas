import { en, type TranslationKey } from "./locales/en";
import { hi } from "./locales/hi";
import { kn } from "./locales/kn";
import { te } from "./locales/te";
import { ta } from "./locales/ta";
import { ml } from "./locales/ml";
import { mr } from "./locales/mr";
import { gu } from "./locales/gu";
import { bn } from "./locales/bn";
import { pa } from "./locales/pa";
import { or } from "./locales/or";

export type { TranslationKey };

export const LANGUAGES = [
  { code: "en", name: "English", localName: "English", bcp47: "en-IN", dir: "ltr" },
  { code: "hi", name: "Hindi", localName: "हिंदी", bcp47: "hi-IN", dir: "ltr" },
  { code: "kn", name: "Kannada", localName: "ಕನ್ನಡ", bcp47: "kn-IN", dir: "ltr" },
  { code: "te", name: "Telugu", localName: "తెలుగు", bcp47: "te-IN", dir: "ltr" },
  { code: "ta", name: "Tamil", localName: "தமிழ்", bcp47: "ta-IN", dir: "ltr" },
  { code: "ml", name: "Malayalam", localName: "മലയാളം", bcp47: "ml-IN", dir: "ltr" },
  { code: "mr", name: "Marathi", localName: "मराठी", bcp47: "mr-IN", dir: "ltr" },
  { code: "gu", name: "Gujarati", localName: "ગુજરાતી", bcp47: "gu-IN", dir: "ltr" },
  { code: "bn", name: "Bengali", localName: "বাংলা", bcp47: "bn-IN", dir: "ltr" },
  { code: "pa", name: "Punjabi", localName: "ਪੰਜਾਬੀ", bcp47: "pa-IN", dir: "ltr" },
  { code: "or", name: "Odia", localName: "ଓଡ଼ିଆ", bcp47: "or-IN", dir: "ltr" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export type TextDirection = "ltr" | "rtl";

export interface LocaleMeta {
  code: LanguageCode;
  name: string;
  localName: string;
  bcp47: string;
  dir: TextDirection;
}

export const translations: Record<LanguageCode, Record<TranslationKey, string>> = {
  en,
  hi,
  kn,
  te,
  ta,
  ml,
  mr,
  gu,
  bn,
  pa,
  or,
};

export function isValidLanguageCode(value: string | null | undefined): value is LanguageCode {
  return Boolean(value && Object.prototype.hasOwnProperty.call(translations, value));
}

export function getLocaleMeta(lang: LanguageCode): LocaleMeta {
  return LANGUAGES.find((item) => item.code === lang) ?? LANGUAGES[0];
}
