export type NewsCategory =
  | 'all'
  | 'egypt'
  | 'world'
  | 'politics'
  | 'economy'
  | 'sports'
  | 'tech'
  | 'arts'
  | 'incidents'
  | 'health';

export type Language = 'ar' | 'en';
export type ImageQuality = 'high' | 'medium' | 'low';
export type FontPreset = 'cairo' | 'amiri' | 'tajawal';

export interface Article {
  id: string;
  dedupeHash: string;
  title: string;
  summary: string;
  content: string;
  category: Exclude<NewsCategory, 'all'>;
  language: Language;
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
  viewCount?: number;
}

export interface LiveChannel {
  id: string;
  name: string;
  streamUrl: string;
  category: string;
  language: Language;
  isLive: boolean;
  licenseAttribution: string;
  thumbnailUrl: string;
}

export interface AiAnalysis {
  shortHeadline?: string;
  seoDescription?: string;
  bulletSummary?: string[];
  keyEntities?: string[];
  keyDates?: string[];
  topicCategory?: string;
  sourceAttribution?: string;
}

export interface SourceDiagnostic {
  source: string;
  ok: boolean;
  count: number;
  error?: string;
}

export const CATEGORIES: { id: NewsCategory; ar: string; en: string }[] = [
  { id: 'all', ar: 'الرئيسية', en: 'Top Stories' },
  { id: 'egypt', ar: 'مصر', en: 'Egypt' },
  { id: 'world', ar: 'العالم', en: 'World' },
  { id: 'politics', ar: 'السياسة', en: 'Politics' },
  { id: 'economy', ar: 'الاقتصاد', en: 'Economy' },
  { id: 'sports', ar: 'الرياضة', en: 'Sports' },
  { id: 'tech', ar: 'التكنولوجيا', en: 'Technology' },
  { id: 'arts', ar: 'الفن', en: 'Arts' },
  { id: 'incidents', ar: 'الحوادث', en: 'Incidents' },
  { id: 'health', ar: 'الصحة', en: 'Health' },
];
