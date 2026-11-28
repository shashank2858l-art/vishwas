import { NextRequest, NextResponse } from "next/server";

/* ============================================
   TRANSLATION API ROUTE
   Uses google-translate-api-x (FREE, no API key)
   Caches results server-side to minimize calls
   ============================================ */

const cache = new Map<string, string>();
const MAX_CACHE = 2000;

function getCacheKey(text: string, to: string): string {
  return `${to}:${text.slice(0, 300)}`;
}

function setCache(key: string, value: string) {
  if (cache.size >= MAX_CACHE) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, value);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text, texts, to } = body as {
      text?: string;
      texts?: string[];
      to: string;
    };

    if (!to) {
      return NextResponse.json(
        { error: "Missing 'to' language code" },
        { status: 400 }
      );
    }

    if (to === "en") {
      if (texts) return NextResponse.json({ translations: texts });
      return NextResponse.json({ translation: text });
    }

    const { translate } = await import("google-translate-api-x");

    const translateOne = async (input: string): Promise<string> => {
      if (!input || input.trim().length === 0) return input || "";
      const cacheKey = getCacheKey(input, to);
      const cached = cache.get(cacheKey);
      if (cached) return cached;
      try {
        const res = await translate(input, { to, autoCorrect: true });
        const translated = res.text || input;
        setCache(cacheKey, translated);
        return translated;
      } catch {
        return input;
      }
    };

    if (texts && Array.isArray(texts)) {
      const limited = texts.slice(0, 100);
      const results = new Array<string>(limited.length);
      const chunkSize = 8;

      for (let i = 0; i < limited.length; i += chunkSize) {
        const slice = limited.slice(i, i + chunkSize);
        const translatedChunk = await Promise.all(slice.map(translateOne));
        translatedChunk.forEach((value, offset) => {
          results[i + offset] = value;
        });
      }

      return NextResponse.json({ translations: results });
    }

    if (!text || text.trim().length === 0) {
      return NextResponse.json({ translation: text || "" });
    }

    const cacheKey = getCacheKey(text, to);
    const cached = cache.get(cacheKey);
    if (cached) {
      return NextResponse.json({ translation: cached, cached: true });
    }

    const translated = await translateOne(text);
    return NextResponse.json({ translation: translated });
  } catch (err) {
    console.error("Translate API error:", err);
    return NextResponse.json(
      { error: "Translation service failed" },
      { status: 500 }
    );
  }
}
