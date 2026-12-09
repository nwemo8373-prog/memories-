import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import Parser from 'rss-parser';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);

const PORT = Number(process.env.PORT || 3000);
const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

type NewsCategory =
  | 'egypt'
  | 'world'
  | 'politics'
  | 'economy'
  | 'sports'
  | 'tech'
  | 'arts'
  | 'incidents'
  | 'health';

type NewsLanguage = 'ar' | 'en';

interface FeedSource {
  id: string;
  name: string;
  url: string;
  category: NewsCategory;
  language: NewsLanguage;
  locationName: string;
  latitude: number;
  longitude: number;
}

interface AggregatedArticle {
  id: string;
  dedupeHash: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  language: NewsLanguage;
  isBreaking: boolean;
  imageUrl: string;
  sourceName: string;
  sourceUrl: string;
  locationName: string;
  latitude: number;
  longitude: number;
  publishedAt: string;
  updatedAt: string;
  readMinutes: number;
}

const LICENSED_FEEDS: FeedSource[] = [
  {
    id: 'bbc-ar-mideast',
    name: 'BBC News عربي',
    url: 'https://feeds.bbci.co.uk/arabic/rss.xml',
    category: 'world',
    language: 'ar',
    locationName: 'القاهرة / الشرق الأوسط',
    latitude: 30.0444,
    longitude: 31.2357,
  },
  {
    id: 'aljazeera-ar',
    name: 'الجزيرة نت',
    url: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9',
    category: 'politics',
    language: 'ar',
    locationName: 'الدوحة / العالم العربي',
    latitude: 25.2854,
    longitude: 51.531,
  },
  {
    id: 'france24-ar',
    name: 'فرانس 24 عربي',
    url: 'https://www.france24.com/ar/rss',
    category: 'world',
    language: 'ar',
    locationName: 'باريس / دولي',
    latitude: 48.8566,
    longitude: 2.3522,
  },
  {
    id: 'skynews-ar-egypt',
    name: 'سكاي نيوز عربية',
    url: 'https://www.skynewsarabia.com/rss',
    category: 'egypt',
    language: 'ar',
    locationName: 'القاهرة / أبو ظبي',
    latitude: 30.0444,
    longitude: 31.2357,
  },
  {
    id: 'bbc-world-en',
    name: 'BBC World News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    category: 'world',
    language: 'en',
    locationName: 'London / Global',
    latitude: 51.5074,
    longitude: -0.1278,
  },
  {
    id: 'bbc-tech-en',
    name: 'BBC Technology',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    category: 'tech',
    language: 'en',
    locationName: 'San Francisco / Global',
    latitude: 37.7749,
    longitude: -122.4194,
  },
  {
    id: 'bbc-business-en',
    name: 'BBC Business',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    category: 'economy',
    language: 'en',
    locationName: 'New York / Global',
    latitude: 40.7128,
    longitude: -74.006,
  },
  {
    id: 'bbc-health-en',
    name: 'BBC Health',
    url: 'https://feeds.bbci.co.uk/news/health/rss.xml',
    category: 'health',
    language: 'en',
    locationName: 'Geneva / Global',
    latitude: 46.2044,
    longitude: 6.1432,
  },
  {
    id: 'bbc-sport-en',
    name: 'BBC Sport',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
    category: 'sports',
    language: 'en',
    locationName: 'London / International',
    latitude: 51.556,
    longitude: -0.2795,
  },
];

const rssParser = new Parser({
  timeout: 9000,
  headers: {
    'User-Agent': 'NEGM-NEWS-Aggregator/1.0 (+https://negmnews.app)',
    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
  },
  customFields: {
    item: [
      ['media:thumbnail', 'mediaThumbnail'],
      ['media:content', 'mediaContent'],
      ['content:encoded', 'contentEncoded'],
    ],
  },
});

let cachedArticles: AggregatedArticle[] = [];
let lastFeedSyncAt = 0;
let lastSyncStatus: { source: string; ok: boolean; count: number; error?: string }[] = [];
let syncInFlight: Promise<void> | null = null;

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createTtsAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const aiClient = createAiClient();
const ttsAiClient = createTtsAiClient();

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyArticleCategory(text: string, fallback: NewsCategory): NewsCategory {
  const lower = text.toLowerCase();
  if (/مصر|القاهرة|الإسكندرية|السيسي|الجنيه المصري|egypt|cairo|suez/.test(lower)) return 'egypt';
  if (/اقتصاد|بورصة|أسهم|بنك|تضخم|دولار|economy|market|inflation|bank|trade/.test(lower)) return 'economy';
  if (/رياضة|كرة|مباراة|دوري|الأهلي|الزمالك|محمد صلاح|football|sport|league|olympic/.test(lower)) return 'sports';
  if (/تكنولوجيا|ذكاء اصطناعي|تطبيق|هاتف|برمجة|tech|ai|software|cyber|apple|google/.test(lower)) return 'tech';
  if (/صحة|طب|مستشفى|مرض|علاج|لقاح|health|medical|hospital|who/.test(lower)) return 'health';
  if (/فن|سينما|فيلم|مهرجان|مسرح|موسيقى|art|film|cinema|music|culture/.test(lower)) return 'arts';
  if (/حادث|حريق|جريمة|نيابة|شرطة|أمن|accident|police|crash|court|crime/.test(lower)) return 'incidents';
  if (/سياسة|حكومة|برلمان|انتخابات|وزير|رئيس|أمم متحدة|politic|minister|election|parliament|diplom/.test(lower)) return 'politics';
  return fallback;
}

function extractImageFromItem(item: Record<string, unknown>): string {
  const enclosure = item.enclosure as { url?: string } | undefined;
  if (enclosure?.url && /^https?:\/\//i.test(enclosure.url)) return enclosure.url;
  const mediaContent = item.mediaContent as { $?: { url?: string } } | Array<{ $?: { url?: string } }> | undefined;
  if (Array.isArray(mediaContent) && mediaContent[0]?.$?.url) return mediaContent[0].$.url;
  if (!Array.isArray(mediaContent) && mediaContent?.$?.url) return mediaContent.$.url;
  const mediaThumb = item.mediaThumbnail as { $?: { url?: string } } | Array<{ $?: { url?: string } }> | undefined;
  if (Array.isArray(mediaThumb) && mediaThumb[0]?.$?.url) return mediaThumb[0].$.url;
  if (!Array.isArray(mediaThumb) && mediaThumb?.$?.url) return mediaThumb.$.url;
  const rawHtml = String(item.contentEncoded || item.content || '');
  const imgMatch = rawHtml.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch?.[1]) return imgMatch[1];
  return '';
}

function computeDedupeHash(title: string, link: string): string {
  const normalized = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const base = normalized.length > 12 ? normalized : link;
  return crypto.createHash('sha256').update(base).digest('hex').slice(0, 24);
}

async function syncLicensedFeeds(force = false): Promise<void> {
  const now = Date.now();
  if (!force && cachedArticles.length > 0 && now - lastFeedSyncAt < REFRESH_INTERVAL_MS) {
    return;
  }
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const seenHashes = new Set<string>();
    const collected: AggregatedArticle[] = [];
    const statusList: { source: string; ok: boolean; count: number; error?: string }[] = [];

    await Promise.all(
      LICENSED_FEEDS.map(async (source) => {
        try {
          const parsed = await rssParser.parseURL(source.url);
          const items = (parsed.items || []).slice(0, 12);
          let accepted = 0;

          for (const rawItem of items) {
            const item = rawItem as unknown as Record<string, unknown>;
            const title = stripHtml(String(item.title || '')).slice(0, 210);
            const link = String(item.link || '').trim();
            if (!title || !/^https?:\/\//i.test(link)) continue;

            const dedupeHash = computeDedupeHash(title, link);
            if (seenHashes.has(dedupeHash)) continue;
            seenHashes.add(dedupeHash);

            const contentRaw = String(
              item.contentEncoded || item.contentSnippet || item.content || item.summary || title
            );
            const cleanContent = stripHtml(contentRaw).slice(0, 6000) || title;
            const summary = stripHtml(String(item.contentSnippet || cleanContent)).slice(0, 320);
            const publishedDate = item.isoDate || item.pubDate ? new Date(String(item.isoDate || item.pubDate)) : new Date();
            const safeIso = Number.isNaN(publishedDate.getTime()) ? new Date().toISOString() : publishedDate.toISOString();
            const ageHours = Math.max(0, (Date.now() - new Date(safeIso).getTime()) / 3600000);
            const category = classifyArticleCategory(`${title} ${summary}`, source.category);
            const isBreaking =
              ageHours <= 3 &&
              (/عاجل|breaking|urgent|alert/i.test(title) || accepted === 0);

            collected.push({
              id: dedupeHash,
              dedupeHash,
              title,
              summary,
              content: cleanContent,
              category,
              language: source.language,
              isBreaking,
              imageUrl: extractImageFromItem(item),
              sourceName: source.name,
              sourceUrl: link,
              locationName: source.locationName,
              latitude: source.latitude,
              longitude: source.longitude,
              publishedAt: safeIso,
              updatedAt: new Date().toISOString(),
              readMinutes: Math.max(1, Math.min(15, Math.ceil(cleanContent.split(/\s+/).length / 180))),
            });
            accepted += 1;
          }

          statusList.push({ source: source.name, ok: true, count: accepted });
        } catch (err) {
          statusList.push({
            source: source.name,
            ok: false,
            count: 0,
            error: err instanceof Error ? err.message : 'Feed fetch failed',
          });
        }
      })
    );

    collected.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    if (collected.length > 0) {
      cachedArticles = collected;
      lastFeedSyncAt = Date.now();
    }
    lastSyncStatus = statusList;
    syncInFlight = null;
  })();

  return syncInFlight;
}

const PROFANITY_PATTERNS = [
  /\b(spam|scam|viagra|casino|xxx|fuck|shit|bitch|asshole)\b/i,
  /(كس|شرموط|عرص|متناك|خول|قحبة|زبي)/i,
  /(http:\/\/|https:\/\/|t\.me\/|wa\.me\/)/i,
];

function evaluateModeration(text: string): { allowed: boolean; flaggedReason: string | null } {
  for (const rx of PROFANITY_PATTERNS) {
    if (rx.test(text)) {
      return {
        allowed: false,
        flaggedReason: 'تم رصد محتوى مخالف أو رابط ترويجي غير مسموح به.',
      };
    }
  }
  return { allowed: true, flaggedReason: null };
}

const SafeAnalyzeSchema = z.object({
  title: z.string().min(1).max(300),
  content: z.string().min(1).max(20000),
  sourceName: z.string().min(1).max(120),
  publishedAt: z.string().max(80).optional(),
  language: z.enum(['ar', 'en']).default('ar'),
});

const SafeChatSchema = z.object({
  question: z.string().min(1).max(1000),
  articleTitle: z.string().max(300).optional(),
  articleContent: z.string().max(15000).optional(),
  sourceName: z.string().max(120).optional(),
  language: z.enum(['ar', 'en']).default('ar'),
});

const SafeCompareSchema = z.object({
  topic: z.string().min(2).max(200),
  articles: z
    .array(
      z.object({
        title: z.string().max(300),
        summary: z.string().max(1000),
        sourceName: z.string().max(120),
        publishedAt: z.string().max(80),
      })
    )
    .min(1)
    .max(8),
  language: z.enum(['ar', 'en']).default('ar'),
});

const SafeTtsSchema = z.object({
  text: z.string().min(2).max(3500),
  language: z.enum(['ar', 'en']).default('ar'),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  // Initial background feed warm-up (non-blocking)
  void syncLicensedFeeds(false);

  // Periodic 15-minute server check respecting source rate limits
  setInterval(() => {
    void syncLicensedFeeds(true);
  }, REFRESH_INTERVAL_MS);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      cachedCount: cachedArticles.length,
      lastFeedSyncAt: lastFeedSyncAt ? new Date(lastFeedSyncAt).toISOString() : null,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/news', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    if (forceRefresh && Date.now() - lastFeedSyncAt > 60_000) {
      await syncLicensedFeeds(true);
    } else if (cachedArticles.length === 0) {
      await syncLicensedFeeds(false);
    }

    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(30, Math.max(5, Number(req.query.pageSize || 12)));

    let filtered = cachedArticles;
    if (category !== 'all') {
      filtered = filtered.filter((a) => a.category === category);
    }
    if (lang === 'ar' || lang === 'en') {
      filtered = filtered.filter((a) => a.language === lang);
    }
    if (q) {
      filtered = filtered.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.sourceName.toLowerCase().includes(q) ||
          a.locationName.toLowerCase().includes(q)
      );
    }

    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    res.json({
      items,
      total: filtered.length,
      page,
      hasMore: start + pageSize < filtered.length,
      lastSyncedAt: lastFeedSyncAt ? new Date(lastFeedSyncAt).toISOString() : null,
      sourceDiagnostics: lastSyncStatus,
    });
  });

  app.get('/api/live-channels', (_req, res) => {
    res.json({
      channels: [
        {
          id: 'france24-ar-live',
          name: 'فرانس 24 — البث الرسمي',
          streamUrl: 'https://live.france24.com/hls/live/2037220-b/F24_AR_HI_HLS/master.m3u8',
          category: 'world',
          language: 'ar',
          isLive: true,
          licenseAttribution: 'Official public HLS broadcast by France Médias Monde (France 24 Arabic).',
          thumbnailUrl: '/src/assets/images/broadcast_studio_backdrop_1796829978073.jpg',
        },
        {
          id: 'france24-en-live',
          name: 'France 24 English — Official Live',
          streamUrl: 'https://live.france24.com/hls/live/2037218-b/F24_EN_HI_HLS/master.m3u8',
          category: 'world',
          language: 'en',
          isLive: true,
          licenseAttribution: 'Official public HLS broadcast by France Médias Monde (France 24 English).',
          thumbnailUrl: '/src/assets/images/broadcast_studio_backdrop_1796829978073.jpg',
        },
        {
          id: 'dw-ar-live',
          name: 'DW عربية — البث المباشر الرسمي',
          streamUrl: 'https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8',
          category: 'world',
          language: 'ar',
          isLive: true,
          licenseAttribution: 'Official public HLS broadcast by Deutsche Welle (DW Arabic).',
          thumbnailUrl: '/src/assets/images/editorial_newsroom_hero_1796829977700.jpg',
        },
        {
          id: 'dw-en-live',
          name: 'DW News — Official Live',
          streamUrl: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8',
          category: 'world',
          language: 'en',
          isLive: true,
          licenseAttribution: 'Official public HLS broadcast by Deutsche Welle (DW News).',
          thumbnailUrl: '/src/assets/images/editorial_newsroom_hero_1796829977700.jpg',
        },
      ],
    });
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const parsed = SafeAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid article payload', details: parsed.error.flatten() });
      return;
    }
    if (!aiClient) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment secrets. Add GEMINI_API_KEY to activate مساعد نجم.',
      });
      return;
    }

    const { title, content, sourceName, publishedAt, language } = parsed.data;
    const isAr = language === 'ar';

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze ONLY the provided article text below. Never invent facts, names, dates, or external sources.\n\nSource: ${sourceName}\nPublished: ${publishedAt || 'Unknown'}\nTitle: ${title}\nContent:\n${content}`,
        config: {
          systemInstruction: isAr
            ? 'أنت مساعد نجم الإخباري. لخص الخبر بدقة في نقاط واضحة واستخرج الأسماء والتواريخ والحقائق المذكورة فقط دون أي اختلاق، وانسِب المعلومة إلى مصدرها الحقيقي.'
            : 'You are Negm Assistant. Summarize accurately in concise bullets, extract only entities, dates, and facts present in the text without fabricating any details, and cite the original source.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              shortHeadline: { type: Type.STRING },
              seoDescription: { type: Type.STRING },
              bulletSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyEntities: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyDates: { type: Type.ARRAY, items: { type: Type.STRING } },
              topicCategory: { type: Type.STRING },
              sourceAttribution: { type: Type.STRING },
            },
          },
        },
      });

      const data = JSON.parse(response.text || '{}');
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI analysis failed';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/ai/explain', async (req, res) => {
    const parsed = SafeAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid article payload' });
      return;
    }
    if (!aiClient) {
      res.status(503).json({ error: 'GEMINI_API_KEY is missing in environment secrets.' });
      return;
    }

    const { title, content, sourceName, language } = parsed.data;
    const isAr = language === 'ar';

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Explain this news item clearly for a general reader based strictly on the provided text.\nSource: ${sourceName}\nTitle: ${title}\nBody: ${content}`,
        config: {
          systemInstruction: isAr
            ? 'اشرح الخبر بلغة عربية مبسطة وواضحة في 3 فقرات قصيرة: ماذا حدث؟ ولماذا يهم القارئ؟ وما الذي نعرفه مؤكدًا من المصدر؟ لا تختلق أي معلومات خارج النص.'
            : 'Explain the story simply in 3 short sections: What happened, Why it matters, and What is confirmed by the source. Never fabricate facts.',
        },
      });
      res.json({ explanation: response.text || '', sourceName });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Explain failed' });
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    const parsed = SafeChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request' });
      return;
    }
    if (!aiClient) {
      res.status(503).json({ error: 'GEMINI_API_KEY is missing in environment secrets.' });
      return;
    }

    const { question, articleTitle, articleContent, sourceName, language } = parsed.data;
    const isAr = language === 'ar';

    try {
      const contextBlock = articleContent
        ? `Article Title: ${articleTitle || ''}\nSource: ${sourceName || ''}\nText:\n${articleContent}`
        : `Recent Headlines:\n${cachedArticles
            .slice(0, 10)
            .map((a) => `- [${a.sourceName}] ${a.title} (${a.publishedAt})`)
            .join('\n')}`;

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${contextBlock}\n\nReader Question: ${question}`,
        config: {
          systemInstruction: isAr
            ? 'أنت مساعد نجم الذكي داخل منصة NEGM NEWS. أجب بدقة واختصار اعتمادًا على النصوص والمصادر المتاحة فقط. إذا لم تتوفر معلومة في النص، صرّح بذلك بوضوح ولا تختلق مصادر.'
            : 'You are Negm Assistant inside NEGM NEWS. Answer concisely using only the provided text and verified sources. If information is missing, state so clearly.',
        },
      });
      res.json({ reply: response.text || '' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Chat failed' });
    }
  });

  app.post('/api/ai/compare', async (req, res) => {
    const parsed = SafeCompareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid compare payload' });
      return;
    }
    if (!aiClient) {
      res.status(503).json({ error: 'GEMINI_API_KEY is missing in environment secrets.' });
      return;
    }

    const { topic, articles, language } = parsed.data;
    const isAr = language === 'ar';

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Topic: ${topic}\n\nCoverage items:\n${articles
          .map((a, idx) => `${idx + 1}. Source: ${a.sourceName} (${a.publishedAt})\nTitle: ${a.title}\nSummary: ${a.summary}`)
          .join('\n\n')}`,
        config: {
          systemInstruction: isAr
            ? 'قارن تغطية المصادر المذكورة للخبر دون انحياز ودون إضافة معلومات غير موجودة. اذكر نقاط الاتفاق، وزوايا التركيز المختلفة لكل مصدر.'
            : 'Compare how the listed sources cover this story objectively without inventing details. Highlight points of consensus and each outlet angle.',
        },
      });
      res.json({ comparison: response.text || '' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Coverage comparison failed' });
    }
  });

  app.post('/api/ai/digest', async (req, res) => {
    const edition = req.body?.edition === 'evening' ? 'evening' : 'morning';
    const language = req.body?.language === 'en' ? 'en' : 'ar';
    if (!aiClient) {
      res.status(503).json({ error: 'GEMINI_API_KEY is missing in environment secrets.' });
      return;
    }

    await syncLicensedFeeds(false);
    const pool = cachedArticles.filter((a) => a.language === language).slice(0, 12);
    if (pool.length === 0) {
      res.status(404).json({ error: 'No articles available yet to generate digest.' });
      return;
    }

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate the ${edition} news briefing from these real articles:\n${pool
          .map((a) => `- [${a.sourceName}] (${a.category}) ${a.title}: ${a.summary}`)
          .join('\n')}`,
        config: {
          systemInstruction:
            language === 'ar'
              ? 'أعدّ النشرة الإخبارية اليومية لمنصة نجم نيوز في نقاط مرتبة مع ذكر اسم المصدر لكل خبر وعدم اختلاق أي تفاصيل.'
              : 'Prepare the daily NEGM NEWS briefing in structured bullet points, citing each source accurately without inventing facts.',
        },
      });
      res.json({
        edition,
        language,
        generatedAt: new Date().toISOString(),
        digest: response.text || '',
        articleCount: pool.length,
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Digest failed' });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    const parsed = SafeTtsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid TTS payload' });
      return;
    }
    if (!ttsAiClient) {
      res.status(503).json({ error: 'GEMINI_API_KEY is missing in environment secrets.' });
      return;
    }

    const { text, language } = parsed.data;
    try {
      const response = await ttsAiClient.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style:
                    language === 'ar'
                      ? 'قارئ أخبار عربي محترف بنبرة هادئة وواضحة ومخارج حروف سليمة'
                      : 'Clear, authoritative broadcast news anchor',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Audio synthesis returned empty payload.' });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'TTS failed' });
    }
  });

  app.post('/api/moderation/filter', (req, res) => {
    const body = typeof req.body?.body === 'string' ? req.body.body : '';
    res.json(evaluateModeration(body));
  });

  // Safe read-only inspector for the generated Android + Functions + Workflow deliverables
  const ALLOWED_PREFIXES = ['app/', 'gradle/', 'functions/', '.github/'];
  const ALLOWED_ROOT_FILES = [
    'build.gradle.kts',
    'settings.gradle.kts',
    'gradle.properties',
    'firestore.rules',
    'storage.rules',
    'firebase.json',
    'ANDROID_SETUP_AND_TEST_REPORT.md',
  ];

  function collectDeliverablePaths(): string[] {
    const results: string[] = [];
    for (const rootFile of ALLOWED_ROOT_FILES) {
      if (fs.existsSync(path.join(ROOT_DIR, rootFile))) {
        results.push(rootFile);
      }
    }
    const walk = (relDir: string) => {
      const full = path.join(ROOT_DIR, relDir);
      if (!fs.existsSync(full)) return;
      for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
        const relPath = path.posix.join(relDir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'build') continue;
          walk(relPath);
        } else {
          results.push(relPath);
        }
      }
    };
    for (const prefix of ALLOWED_PREFIXES) {
      walk(prefix.replace(/\/$/, ''));
    }
    return results.sort();
  }

  app.get('/api/project-files', (_req, res) => {
    res.json({ files: collectDeliverablePaths() });
  });

  app.get('/api/project-file', (req, res) => {
    const rel = typeof req.query.path === 'string' ? req.query.path.replace(/^\/+/, '') : '';
    const isAllowed =
      ALLOWED_ROOT_FILES.includes(rel) || ALLOWED_PREFIXES.some((prefix) => rel.startsWith(prefix));
    if (!rel || !isAllowed) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const resolved = path.resolve(ROOT_DIR, rel);
    if (!resolved.startsWith(ROOT_DIR + path.sep) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.json({ path: rel, content: fs.readFileSync(resolved, 'utf8') });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEGM NEWS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEGM NEWS server:', err);
  process.exit(1);
});
