import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Flame,
  History,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  auth,
  onAuthStateChanged,
  signOut,
  testFirestoreConnection,
  type User,
} from './lib/firebase';
import {
  CATEGORIES,
  type Article,
  type FontPreset,
  type ImageQuality,
  type Language,
  type NewsCategory,
  type SourceDiagnostic,
} from './types/news';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { ArticleModal } from './components/ArticleModal';
import { SettingsModal } from './components/SettingsModal';
import { LiveAndMapView } from './components/LiveAndMapView';
import { DigestView } from './components/DigestView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AndroidExplorerView } from './components/AndroidExplorerView';

type AppTab = 'news' | 'live' | 'digest' | 'admin' | 'android';
type FeedViewMode = 'all' | 'saved' | 'history';

const SAVED_KEY = 'negm_offline_bookmarks_v1';
const HISTORY_KEY = 'negm_read_history_v1';
const FEED_CACHE_KEY = 'negm_cached_feed_v1';

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('negm_lang');
    return saved === 'en' ? 'en' : 'ar';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('negm_dark') === '1');
  const [imageQuality, setImageQuality] = useState<ImageQuality>(() => {
    const saved = localStorage.getItem('negm_img_quality');
    if (saved === 'high' || saved === 'medium' || saved === 'low') return saved;
    return localStorage.getItem('negm_datasaver') === '1' ? 'low' : 'high';
  });
  const [fontPreset, setFontPreset] = useState<FontPreset>(() => {
    const saved = localStorage.getItem('negm_font_preset');
    return saved === 'amiri' || saved === 'tajawal' ? saved : 'cairo';
  });
  const [fontScale, setFontScale] = useState<number>(() => {
    const saved = Number(localStorage.getItem('negm_font_scale'));
    return Number.isFinite(saved) && saved >= 0.85 && saved <= 1.35 ? saved : 1;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('news');
  const [category, setCategory] = useState<NewsCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [articles, setArticles] = useState<Article[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FEED_CACHE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [diagnostics, setDiagnostics] = useState<SourceDiagnostic[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [bookmarks, setBookmarks] = useState<Article[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [readHistory, setReadHistory] = useState<Article[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [feedMode, setFeedMode] = useState<FeedViewMode>('all');
  const [breakingOnly, setBreakingOnly] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const savedScrollYRef = useRef<number | null>(null);

  const isAr = language === 'ar';
  const dataSaver = imageQuality === 'low';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    localStorage.setItem('negm_lang', language);
  }, [language, isAr]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('negm_dark', darkMode ? '1' : '0');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('negm_img_quality', imageQuality);
    localStorage.setItem('negm_datasaver', imageQuality === 'low' ? '1' : '0');
  }, [imageQuality]);

  useEffect(() => {
    localStorage.setItem('negm_font_preset', fontPreset);
  }, [fontPreset]);

  useEffect(() => {
    localStorage.setItem('negm_font_scale', String(fontScale));
  }, [fontScale]);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => setUser(nextUser));
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const fetchNews = useCallback(
    async (targetPage: number, replace: boolean, forceRefresh = false) => {
      setLoading(true);
      setFeedError(null);
      try {
        const params = new URLSearchParams({
          category,
          lang: language,
          q: searchQuery,
          page: String(targetPage),
          pageSize: '12',
          ...(forceRefresh ? { refresh: '1' } : {}),
        });
        const res = await fetch(`/api/news?${params.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const incoming: Article[] = data.items || [];
        setArticles((prev) => {
          const next = replace
            ? incoming
            : Array.from(new Map([...prev, ...incoming].map((item) => [item.id, item])).values());
          if (replace && category === 'all' && !searchQuery.trim() && next.length > 0) {
            try {
              localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(next.slice(0, 24)));
            } catch {
              // ignore quota error
            }
          }
          return next;
        });
        setHasMore(Boolean(data.hasMore));
        setPage(targetPage);
        setLastSyncedAt(data.lastSyncedAt || null);
        setDiagnostics(data.sourceDiagnostics || []);
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Network error loading news');
      } finally {
        setLoading(false);
      }
    },
    [category, language, searchQuery]
  );

  useEffect(() => {
    void fetchNews(1, true);
  }, [fetchNews]);

  // Infinite scroll observer
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || activeTab !== 'news' || feedMode !== 'all') return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        void fetchNews(page + 1, false);
      }
    });
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasMore, loading, page, activeTab, feedMode, fetchNews]);

  function openArticle(article: Article) {
    savedScrollYRef.current = window.scrollY;
    setSelectedArticle(article);
    setReadHistory((prev) => {
      const next = [article, ...prev.filter((a) => a.id !== article.id)].slice(0, 30);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore quota error
      }
      return next;
    });
  }

  function closeArticle() {
    setSelectedArticle(null);
    const y = savedScrollYRef.current;
    if (y !== null) {
      savedScrollYRef.current = null;
      requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }));
    }
  }

  function toggleBookmark(article: Article) {
    setBookmarks((prev) => {
      const exists = prev.some((a) => a.id === article.id);
      const next = exists ? prev.filter((a) => a.id !== article.id) : [article, ...prev];
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      return next;
    });
  }

  const displayedArticles = useMemo(() => {
    const base = feedMode === 'saved' ? bookmarks : feedMode === 'history' ? readHistory : articles;
    return breakingOnly ? base.filter((a) => a.isBreaking) : base;
  }, [feedMode, bookmarks, readHistory, articles, breakingOnly]);

  const trendingArticles = useMemo(() => {
    if (articles.length < 4) return [];
    return [...articles]
      .sort((a, b) => Number(b.isBreaking) - Number(a.isBreaking) || (b.viewCount || 0) - (a.viewCount || 0))
      .slice(0, 4);
  }, [articles]);

  const leadArticle = displayedArticles[0];
  const secondaryArticles = displayedArticles.slice(1);
  const breakingHeadline = articles.find((a) => a.isBreaking) || articles[0];

  const tabItems: Array<{ id: AppTab; ar: string; en: string }> = [
    { id: 'news', ar: 'الأخبار', en: 'Headlines' },
    { id: 'live', ar: 'البث والخريطة', en: 'Live & Map' },
    { id: 'digest', ar: 'النشرة اليومية', en: 'Daily Digest' },
    { id: 'admin', ar: 'لوحة الإدارة', en: 'Admin' },
    { id: 'android', ar: 'مشروع أندرويد', en: 'Android Code' },
  ];

  return (
    <ErrorBoundary>
      <div className={`min-h-screen flex flex-col bg-[#faf8f5] dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-preset-${fontPreset}`}>
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-40 border-b border-stone-200 dark:border-slate-800 bg-[#faf8f5]/95 dark:bg-[#090d16]/95 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('news')}
              className="font-editorial text-xl font-bold tracking-tight whitespace-nowrap shrink-0"
            >
              {isAr ? 'نجم نيوز' : 'NEGM NEWS'}
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => setActiveTab('news')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white ${
                  activeTab === 'news' ? 'text-slate-950 dark:text-amber-400 font-bold' : ''
                }`}
              >
                {isAr ? 'الأخبار' : 'Headlines'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('live')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white ${
                  activeTab === 'live' ? 'text-slate-950 dark:text-amber-400 font-bold' : ''
                }`}
              >
                {isAr ? 'البث والخريطة' : 'Live & Map'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('digest')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white ${
                  activeTab === 'digest' ? 'text-slate-950 dark:text-amber-400 font-bold' : ''
                }`}
              >
                {isAr ? 'النشرة اليومية' : 'Daily Digest'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white ${
                  activeTab === 'admin' ? 'text-slate-950 dark:text-amber-400 font-bold' : ''
                }`}
              >
                {isAr ? 'لوحة الإدارة' : 'Admin'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white ${
                  activeTab === 'android' ? 'text-slate-950 dark:text-amber-400 font-bold' : ''
                }`}
              >
                {isAr ? 'مشروع أندرويد' : 'Android Code'}
              </button>
            </nav>

            <div className="shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-stone-300 dark:border-slate-700 whitespace-nowrap shrink-0"
                >
                  {isAr ? 'خروج' : 'Sign Out'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap shrink-0"
                >
                  {isAr ? 'تسجيل الدخول' : 'Sign In'}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Breaking Ticker */}
        {breakingHeadline && (
          <div className="bg-red-700 text-white text-xs py-2 px-4">
            <div className="max-w-7xl mx-auto flex items-center gap-3 overflow-hidden">
              <span className="font-bold shrink-0">{isAr ? 'عاجل' : 'BREAKING'}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openArticle(breakingHeadline)}
                className="truncate hover:underline text-start"
              >
                {breakingHeadline.title}
              </button>
            </div>
          </div>
        )}

        {/* Workspace Toolbar (language, dark mode, image quality, fonts & settings, bookmarks, mobile nav) */}
        <div className="border-b border-stone-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40">
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex md:hidden items-center gap-2 overflow-x-auto">
              {tabItems.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1 text-xs rounded-md whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAr ? tab.ar : tab.en}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setLanguage((l) => (l === 'ar' ? 'en' : 'ar'))}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 font-semibold whitespace-nowrap"
              >
                {isAr ? 'English' : 'العربية'}
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 flex items-center gap-1.5 whitespace-nowrap"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {darkMode ? (isAr ? 'نهاري' : 'Light') : (isAr ? 'ليلي' : 'Dark')}
              </button>
              <button
                type="button"
                onClick={() => setImageQuality((q) => (q === 'low' ? 'high' : 'low'))}
                className={`px-3 py-1.5 rounded-lg border whitespace-nowrap ${
                  dataSaver
                    ? 'border-amber-600 text-amber-700 dark:text-amber-400 font-semibold'
                    : 'border-stone-300 dark:border-slate-700'
                }`}
              >
                {isAr ? 'توفير البيانات' : 'Data Saver'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('news');
                  setFeedMode((m) => (m === 'saved' ? 'all' : 'saved'));
                }}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 whitespace-nowrap ${
                  feedMode === 'saved'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-transparent'
                    : 'border-stone-300 dark:border-slate-700'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                {isAr ? `المحفوظة (${bookmarks.length})` : `Saved (${bookmarks.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('news');
                  setFeedMode((m) => (m === 'history' ? 'all' : 'history'));
                }}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 whitespace-nowrap ${
                  feedMode === 'history'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-transparent'
                    : 'border-stone-300 dark:border-slate-700'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                {isAr ? `السجل (${readHistory.length})` : `History (${readHistory.length})`}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 flex items-center gap-1.5 whitespace-nowrap hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <Settings className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {isAr ? 'الصور والخطوط' : 'Display Settings'}
              </button>
            </div>

            {isOffline && (
              <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <WifiOff className="w-3.5 h-3.5" />
                {isAr ? 'وضع دون إنترنت — اعرض المحفوظة' : 'Offline — viewing saved items'}
              </div>
            )}
          </div>
        </div>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-8">
          {activeTab === 'news' && (
            <div className="space-y-8">
              {/* Search & Refresh Bar */}
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1 max-w-xl">
                  <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isAr
                        ? 'بحث ذكي بالكلمات أو الشخصيات أو المواقع...'
                        : 'Smart search by keyword, person, or location...'
                    }
                    className="w-full ps-10 pe-4 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  {lastSyncedAt && (
                    <span className="font-tabular">
                      {isAr ? 'آخر تحديث:' : 'Synced:'}{' '}
                      {new Date(lastSyncedAt).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void fetchNews(1, true, true)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    {isAr ? 'تحديث الآن' : 'Refresh'}
                  </button>
                </div>
              </div>

              {/* 9 Categories Segmented Bar + Breaking Only filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setBreakingOnly((b) => !b)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                    breakingOnly
                      ? 'bg-red-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  {isAr ? 'عاجل فقط' : 'Breaking'}
                </button>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setFeedMode('all');
                      setCategory(cat.id);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      feedMode === 'all' && category === cat.id
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {isAr ? cat.ar : cat.en}
                  </button>
                ))}
              </div>

              {feedError && (
                <div className="p-4 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
                  {feedError}
                </div>
              )}

              {!loading && displayedArticles.length === 0 && (
                <div className="p-10 text-center border border-stone-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 space-y-2">
                  <p className="font-semibold">
                    {feedMode === 'saved'
                      ? isAr ? 'لا توجد أخبار محفوظة بعد.' : 'No saved articles yet.'
                      : feedMode === 'history'
                      ? isAr ? 'سجل القراءة فارغ حاليًا.' : 'Reading history is empty.'
                      : isAr ? 'لم يتم العثور على أخبار مطابقة.' : 'No matching stories found.'}
                  </p>
                  {diagnostics.length > 0 && (
                    <p className="text-xs text-slate-500">
                      {diagnostics.map((d) => `${d.source}: ${d.ok ? d.count : 'offline'}`).join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {/* Lead Hero Story */}
              {leadArticle && (
                <article
                  onClick={() => openArticle(leadArticle)}
                  className="cursor-pointer grid grid-cols-1 lg:grid-cols-12 gap-6 border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden items-stretch"
                >
                  {!dataSaver && (
                    <div className="lg:col-span-7 bg-stone-100 dark:bg-slate-800 min-h-[260px]">
                      <img
                        src={
                          leadArticle.imageUrl ||
                          '/src/assets/images/editorial_newsroom_hero_1796829977700.jpg'
                        }
                        alt={leadArticle.title}
                        loading={imageQuality === 'medium' ? 'lazy' : 'eager'}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div
                    className={`${
                      dataSaver ? 'lg:col-span-12' : 'lg:col-span-5'
                    } p-6 md:p-8 flex flex-col justify-between space-y-4`}
                  >
                    <div className="space-y-3">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {leadArticle.sourceName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORIES.find((c) => c.id === leadArticle.category)?.[isAr ? 'ar' : 'en']}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-tabular">{leadArticle.readMinutes} min</span>
                      </div>
                      <h1
                        className="font-editorial font-bold leading-snug text-balance"
                        style={{ fontSize: `${1.65 * fontScale}rem` }}
                      >
                        {leadArticle.title}
                      </h1>
                      <p
                        className="text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4"
                        style={{ fontSize: `${0.92 * fontScale}rem` }}
                      >
                        {leadArticle.summary}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-4 border-t border-stone-200 dark:border-slate-800 text-xs text-slate-500">
                      <span className="font-tabular">
                        {new Date(leadArticle.publishedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBookmark(leadArticle);
                        }}
                        className="p-1.5 rounded-md hover:bg-stone-100 dark:hover:bg-slate-800"
                        aria-label="Bookmark"
                      >
                        <Bookmark
                          className={`w-4 h-4 ${
                            bookmarks.some((b) => b.id === leadArticle.id)
                              ? 'fill-amber-500 text-amber-500'
                              : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </article>
              )}

              {/* Trending & Most Read Strip */}
              {feedMode === 'all' && !breakingOnly && trendingArticles.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>{isAr ? 'الأكثر قراءة وتداولاً' : 'Most Read & Trending'}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {trendingArticles.map((trend, idx) => (
                      <button
                        key={`trend_${trend.id}`}
                        type="button"
                        onClick={() => openArticle(trend)}
                        className="text-start p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/60 transition-colors space-y-1.5"
                      >
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 font-tabular">
                          <span className="font-bold text-amber-700 dark:text-amber-400">0{idx + 1}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{trend.sourceName}</span>
                        </div>
                        <p className="text-xs font-bold leading-snug line-clamp-2">{trend.title}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Editorial Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {secondaryArticles.map((art) => {
                  const saved = bookmarks.some((b) => b.id === art.id);
                  return (
                    <article
                      key={art.id}
                      onClick={() => openArticle(art)}
                      className="cursor-pointer border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col justify-between hover:border-stone-400 dark:hover:border-slate-600 transition-colors"
                    >
                      <div>
                        {!dataSaver && art.imageUrl ? (
                          <img
                            src={art.imageUrl}
                            alt={art.title}
                            loading={imageQuality === 'medium' ? 'lazy' : 'eager'}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-44 object-cover bg-stone-100 dark:bg-slate-800"
                          />
                        ) : null}
                        <div className="p-5 space-y-2.5">
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <span className="font-semibold text-amber-700 dark:text-amber-400">{art.sourceName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{CATEGORIES.find((c) => c.id === art.category)?.[isAr ? 'ar' : 'en']}</span>
                          </div>
                          <h2
                            className="font-bold leading-snug line-clamp-2"
                            style={{ fontSize: `${1.02 * fontScale}rem` }}
                          >
                            {art.title}
                          </h2>
                          <p
                            className="text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed"
                            style={{ fontSize: `${0.82 * fontScale}rem` }}
                          >
                            {art.summary}
                          </p>
                        </div>
                      </div>
                      <div className="px-5 py-3 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                        <span className="font-tabular">
                          {new Date(art.publishedAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBookmark(art);
                          }}
                          aria-label="Bookmark"
                        >
                          <Bookmark className={`w-4 h-4 ${saved ? 'fill-amber-500 text-amber-500' : ''}`} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div ref={sentinelRef} className="h-6" />
            </div>
          )}

          {activeTab === 'live' && (
            <LiveAndMapView
              language={language}
              articles={articles}
              onOpenArticle={openArticle}
            />
          )}

          {activeTab === 'digest' && <DigestView language={language} />}

          {activeTab === 'admin' && (
            <AdminDashboardView
              language={language}
              user={user}
              articles={articles}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          )}

          {activeTab === 'android' && <AndroidExplorerView language={language} />}
        </main>

        <footer className="border-t border-stone-200 dark:border-slate-800 py-6 px-4 text-xs text-slate-500">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <span>NEGM NEWS | نجم نيوز — {new Date().getFullYear()}</span>
            <span>
              {isAr
                ? 'جميع الأخبار منسوبة لمصادرها الرسمية مع روابطها الأصلية.'
                : 'All stories remain attributed to their original licensed publishers.'}
            </span>
          </div>
        </footer>

        <AuthModal open={authModalOpen} language={language} onClose={() => setAuthModalOpen(false)} />
        <SettingsModal
          open={settingsOpen}
          language={language}
          darkMode={darkMode}
          imageQuality={imageQuality}
          fontPreset={fontPreset}
          fontScale={fontScale}
          onClose={() => setSettingsOpen(false)}
          onChangeLanguage={setLanguage}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onChangeImageQuality={setImageQuality}
          onChangeFontPreset={setFontPreset}
          onChangeFontScale={setFontScale}
        />
        <ArticleModal
          article={selectedArticle}
          allArticles={articles}
          language={language}
          imageQuality={imageQuality}
          fontPreset={fontPreset}
          fontScale={fontScale}
          user={user}
          isSaved={selectedArticle ? bookmarks.some((b) => b.id === selectedArticle.id) : false}
          onClose={closeArticle}
          onToggleSave={toggleBookmark}
          onRequireAuth={() => setAuthModalOpen(true)}
        />
      </div>
    </ErrorBoundary>
  );
}
