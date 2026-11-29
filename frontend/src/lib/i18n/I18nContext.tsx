"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  getLocaleMeta,
  isValidLanguageCode,
  LanguageCode,
  TextDirection,
  TranslationKey,
  translations,
} from "./translations";
import {
  formatDate as formatLocalizedDate,
  formatDateTime as formatLocalizedDateTime,
  formatTime as formatLocalizedTime,
} from "../utils";

export const LANG_STORAGE_KEY = "vishwas_lang";

export type TranslationParams = Record<string, string | number>;
export type KeyInput = TranslationKey | (string & {});

interface I18nContextType {
  language: LanguageCode;
  bcp47: string;
  dir: TextDirection;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: KeyInput, params?: TranslationParams) => string;
  tp: (singularKey: KeyInput, pluralKey: KeyInput, count: number, params?: TranslationParams) => string;
  formatDate: (dateString: string) => string;
  formatTime: (dateString: string) => string;
  formatDateTime: (dateString: string) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (amount: number, currency?: string) => string;
  formatRelativeTime: (dateString: string) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);
const warnedMissingKeys = new Set<string>();
const languageListeners = new Set<() => void>();
let inMemoryLanguage: LanguageCode | null = null;

function readStoredLanguage(): LanguageCode {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isValidLanguageCode(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return inMemoryLanguage ?? "en";
}

function getLanguageSnapshot(): LanguageCode {
  return readStoredLanguage();
}

function getServerLanguageSnapshot(): LanguageCode {
  return "en";
}

function subscribeLanguage(callback: () => void): () => void {
  languageListeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      languageListeners.delete(callback);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === LANG_STORAGE_KEY) {
      inMemoryLanguage = isValidLanguageCode(event.newValue) ? event.newValue : null;
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    languageListeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}

function writeStoredLanguage(lang: LanguageCode): void {
  inMemoryLanguage = lang;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage quota or private-browsing security errors
    }
  }
  languageListeners.forEach((listener) => listener());
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, token) => {
    const value = params[token];
    return value !== undefined && value !== null ? String(value) : match;
  });
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const language = useSyncExternalStore(
    subscribeLanguage,
    getLanguageSnapshot,
    getServerLanguageSnapshot
  );

  const meta = useMemo(() => getLocaleMeta(language), [language]);

  // Keep <html lang="..."> and <html dir="..."> synchronized with active locale
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
  }, [meta.code, meta.dir]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    if (!isValidLanguageCode(lang)) return;
    writeStoredLanguage(lang);
  }, []);

  const t = useCallback(
    (key: KeyInput, params?: TranslationParams): string => {
      const dict = translations[language] as Record<string, string>;
      const fallbackDict = translations.en as Record<string, string>;

      const localized = dict[key];
      const english = fallbackDict[key];

      if (!localized && !english && process.env.NODE_ENV !== "production") {
        const warnId = `${language}:${key}`;
        if (!warnedMissingKeys.has(warnId)) {
          warnedMissingKeys.add(warnId);
          console.warn(`[i18n] Missing translation key "${key}" for locale "${language}"`);
        }
      } else if (!localized && process.env.NODE_ENV !== "production") {
        const warnId = `${language}:${key}`;
        if (!warnedMissingKeys.has(warnId)) {
          warnedMissingKeys.add(warnId);
          console.warn(`[i18n] Missing "${key}" in locale "${language}", falling back to English`);
        }
      }

      const resolved = localized ?? english ?? key;
      return interpolate(resolved, params);
    },
    [language]
  );

  const tp = useCallback(
    (
      singularKey: KeyInput,
      pluralKey: KeyInput,
      count: number,
      params?: TranslationParams
    ): string => {
      const key = count === 1 ? singularKey : pluralKey;
      return t(key, { count, ...params });
    },
    [t]
  );

  const formatDate = useCallback(
    (dateString: string) => formatLocalizedDate(dateString, meta.bcp47),
    [meta.bcp47]
  );

  const formatTime = useCallback(
    (dateString: string) => formatLocalizedTime(dateString, meta.bcp47),
    [meta.bcp47]
  );

  const formatDateTime = useCallback(
    (dateString: string) => formatLocalizedDateTime(dateString, meta.bcp47),
    [meta.bcp47]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(meta.bcp47, options).format(value),
    [meta.bcp47]
  );

  const formatCurrency = useCallback(
    (amount: number, currency = "INR") =>
      new Intl.NumberFormat(meta.bcp47, {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(amount),
    [meta.bcp47]
  );

  const formatRelativeTime = useCallback(
    (dateString: string) => {
      const date = new Date(dateString);
      if (Number.isNaN(date.getTime())) return dateString;
      const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
      if (seconds < 60) return t("time.justNow");
      if (seconds < 3600) return t("time.minsAgo", { count: Math.floor(seconds / 60) });
      if (seconds < 86400) return t("time.hoursAgo", { count: Math.floor(seconds / 3600) });
      if (seconds < 604800) return t("time.daysAgo", { count: Math.floor(seconds / 86400) });
      return formatLocalizedDate(dateString, meta.bcp47);
    },
    [meta.bcp47, t]
  );

  const value = useMemo<I18nContextType>(
    () => ({
      language,
      bcp47: meta.bcp47,
      dir: meta.dir,
      setLanguage,
      t,
      tp,
      formatDate,
      formatTime,
      formatDateTime,
      formatNumber,
      formatCurrency,
      formatRelativeTime,
    }),
    [
      language,
      meta.bcp47,
      meta.dir,
      setLanguage,
      t,
      tp,
      formatDate,
      formatTime,
      formatDateTime,
      formatNumber,
      formatCurrency,
      formatRelativeTime,
    ]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return context;
}
