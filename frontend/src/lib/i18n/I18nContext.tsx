"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { translations, LanguageCode } from "./translations";

type I18nContextType = {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string) => string;
};

const I18nContext = createContext<I18nContextType | undefined>(undefined);

const autoTranslateCache = new Map<string, string>();
const pendingTranslations = new Set<string>();
const originalTextNodes = new WeakMap<Text, string>();
const originalPlaceholders = new WeakMap<Element, string>();

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "SVG", "TEXTAREA"]);

function shouldSkipText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return true;
  // Skip pure numbers, punctuation, currency amounts, URLs, or complaint codes.
  if (/^[\d\s.,:%+\-₹$€£/•✓✕→←()[\]]+$/.test(trimmed)) return true;
  if (/^(https?:\/\/|GRV-)/i.test(trimmed)) return true;
  return false;
}

function isSkippableElement(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    if (SKIP_TAGS.has(curr.tagName)) return true;
    if (curr.hasAttribute("data-no-translate")) return true;
    if (curr.classList?.contains("font-mono")) return true;
    curr = curr.parentElement;
  }
  return false;
}

function loadCachedLang(lang: LanguageCode) {
  if (typeof window === "undefined" || lang === "en") return;
  try {
    const raw = sessionStorage.getItem(`vishwas_tr_${lang}`);
    if (!raw) return;
    const entries = JSON.parse(raw) as Record<string, string>;
    for (const [k, v] of Object.entries(entries)) {
      autoTranslateCache.set(`${lang}:${k}`, v);
    }
  } catch {
    // Ignore storage read errors
  }
}

function saveCachedLang(lang: LanguageCode) {
  if (typeof window === "undefined" || lang === "en") return;
  try {
    const prefix = `${lang}:`;
    const obj: Record<string, string> = {};
    for (const [k, v] of autoTranslateCache.entries()) {
      if (k.startsWith(prefix)) {
        obj[k.slice(prefix.length)] = v;
      }
    }
    sessionStorage.setItem(`vishwas_tr_${lang}`, JSON.stringify(obj));
  } catch {
    // Ignore storage quota errors
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>("en");
  const [, setTranslationVersion] = useState(0);
  const batchQueueRef = useRef<string[]>([]);
  const batchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const languageRef = useRef<LanguageCode>("en");
  const isApplyingDomRef = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem("vishwas_lang") as LanguageCode;
    if (saved && translations[saved]) {
      loadCachedLang(saved);
      languageRef.current = saved;
      const timer = setTimeout(() => setLanguageState(saved), 0);
      return () => clearTimeout(timer);
    }
  }, []);

  const setLanguage = (lang: LanguageCode) => {
    loadCachedLang(lang);
    languageRef.current = lang;
    setLanguageState(lang);
    localStorage.setItem("vishwas_lang", lang);
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  };

  const applyDomRef = useRef<(lang: LanguageCode) => void>(() => {});

  const processBatch = useCallback(async () => {
    const targetLang = languageRef.current;
    const batch = [...new Set(batchQueueRef.current)];
    batchQueueRef.current = [];
    if (batch.length === 0 || targetLang === "en") return;

    const chunkSize = 80;
    try {
      for (let i = 0; i < batch.length; i += chunkSize) {
        const chunk = batch.slice(i, i + chunkSize);
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texts: chunk, to: targetLang }),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { translations?: string[] };
        const results = data.translations || [];
        results.forEach((translated, idx) => {
          const original = chunk[idx];
          const cacheKey = `${targetLang}:${original}`;
          pendingTranslations.delete(cacheKey);
          if (translated) {
            autoTranslateCache.set(cacheKey, translated);
          }
        });
      }
      saveCachedLang(targetLang);
      if (languageRef.current === targetLang) {
        applyDomRef.current(targetLang);
        setTranslationVersion((v) => v + 1);
      }
    } catch {
      batch.forEach((text) => pendingTranslations.delete(`${targetLang}:${text}`));
    }
  }, []);

  const applyDomTranslations = useCallback((lang: LanguageCode) => {
    if (typeof document === "undefined" || !document.body) return;
    isApplyingDomRef.current = true;
    const missing = new Set<string>();

    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode() as Text | null;
      while (node) {
        const parent = node.parentElement;
        if (parent && !isSkippableElement(parent)) {
          const current = node.nodeValue || "";
          if (!originalTextNodes.has(node) && !shouldSkipText(current)) {
            originalTextNodes.set(node, current);
          }
          const original = originalTextNodes.get(node);
          if (original) {
            if (lang === "en") {
              if (current !== original) node.nodeValue = original;
            } else {
              const trimmed = original.trim();
              const translated = autoTranslateCache.get(`${lang}:${trimmed}`);
              if (translated) {
                const leading = original.match(/^\s*/)?.[0] || "";
                const trailing = original.match(/\s*$/)?.[0] || "";
                const nextValue = `${leading}${translated}${trailing}`;
                if (current !== nextValue) node.nodeValue = nextValue;
              } else {
                missing.add(trimmed);
              }
            }
          }
        }
        node = walker.nextNode() as Text | null;
      }

      const inputs = document.body.querySelectorAll("input[placeholder], textarea[placeholder]");
      inputs.forEach((el) => {
        if (isSkippableElement(el)) return;
        const placeholder = el.getAttribute("placeholder") || "";
        if (!originalPlaceholders.has(el) && !shouldSkipText(placeholder)) {
          originalPlaceholders.set(el, placeholder);
        }
        const original = originalPlaceholders.get(el);
        if (!original) return;
        if (lang === "en") {
          if (placeholder !== original) el.setAttribute("placeholder", original);
        } else {
          const trimmed = original.trim();
          const translated = autoTranslateCache.get(`${lang}:${trimmed}`);
          if (translated) {
            if (placeholder !== translated) el.setAttribute("placeholder", translated);
          } else {
            missing.add(trimmed);
          }
        }
      });
    } finally {
      isApplyingDomRef.current = false;
    }

    if (lang !== "en" && missing.size > 0) {
      const toFetch = Array.from(missing).filter(
        (text) => !pendingTranslations.has(`${lang}:${text}`)
      );
      if (toFetch.length > 0) {
        toFetch.forEach((text) => {
          pendingTranslations.add(`${lang}:${text}`);
          batchQueueRef.current.push(text);
        });
        if (batchTimerRef.current) clearTimeout(batchTimerRef.current);
        batchTimerRef.current = setTimeout(() => {
          void processBatch();
        }, 80);
      }
    }
  }, [processBatch]);

  useEffect(() => {
    applyDomRef.current = applyDomTranslations;
  }, [applyDomTranslations]);

  useEffect(() => {
    if (typeof document === "undefined" || !document.body) return;
    document.documentElement.lang = language;
    const runTimer = setTimeout(() => applyDomTranslations(language), 40);

    if (language === "en") {
      return () => clearTimeout(runTimer);
    }

    let mutateTimer: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver(() => {
      if (isApplyingDomRef.current) return;
      if (mutateTimer) clearTimeout(mutateTimer);
      mutateTimer = setTimeout(() => applyDomTranslations(languageRef.current), 120);
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      clearTimeout(runTimer);
      if (mutateTimer) clearTimeout(mutateTimer);
      observer.disconnect();
    };
  }, [language, applyDomTranslations]);

  const queueTranslation = useCallback(
    (englishText: string) => {
      const cacheKey = `${language}:${englishText}`;
      if (autoTranslateCache.has(cacheKey) || pendingTranslations.has(cacheKey)) {
        return;
      }
      pendingTranslations.add(cacheKey);
      batchQueueRef.current.push(englishText);
      if (batchTimerRef.current) clearTimeout(batchTimerRef.current);
      batchTimerRef.current = setTimeout(() => {
        void processBatch();
      }, 80);
    },
    [language, processBatch]
  );

  const t = useCallback(
    (key: string): string => {
      const localizedValue = translations[language]?.[key];
      const englishValue = translations["en"]?.[key] || key;

      if (language === "en") return englishValue;
      if (localizedValue && localizedValue !== englishValue) {
        return localizedValue;
      }

      const cacheKey = `${language}:${englishValue}`;
      const cached = autoTranslateCache.get(cacheKey);
      if (cached) return cached;

      queueTranslation(englishValue);
      return englishValue;
    },
    [language, queueTranslation]
  );

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return context;
}
