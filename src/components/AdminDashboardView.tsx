import { useEffect, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { Download, ShieldCheck, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType, type User } from '../lib/firebase';
import { CATEGORIES, type Article, type Language, type NewsCategory } from '../types/news';

interface AdminDashboardViewProps {
  language: Language;
  user: User | null;
  articles: Article[];
  onRequireAuth: () => void;
}

interface ReportDoc {
  id: string;
  targetType: string;
  articleId: string;
  reason: string;
  status: string;
}

interface AuditDoc {
  id: string;
  action: string;
  actorEmail: string;
  summary: string;
}

export function AdminDashboardView({
  language,
  user,
  articles,
  onRequireAuth,
}: AdminDashboardViewProps) {
  const isAr = language === 'ar';
  const isAdmin = Boolean(user && user.email === 'tiknegm@gmail.com' && user.emailVerified);

  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditDoc[]>([]);
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Publish article form
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<Exclude<NewsCategory, 'all'>>('egypt');
  const [newSourceName, setNewSourceName] = useState('NEGM NEWS Desk');
  const [newSourceUrl, setNewSourceUrl] = useState('https://negmnews.app');
  const [newContent, setNewContent] = useState('');
  const [newStatus, setNewStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [isBreaking, setIsBreaking] = useState(false);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);

  // Watermark Studio state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [wmCorner, setWmCorner] = useState<'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'>('bottom-right');
  const [wmOpacity, setWmOpacity] = useState(0.82);
  const [wmScale, setWmScale] = useState(0.18);
  const [baseImageSrc, setBaseImageSrc] = useState('/src/assets/images/editorial_newsroom_hero_1796829977700.jpg');

  useEffect(() => {
    if (!isAdmin) return;
    async function loadAdminCollections() {
      try {
        const repSnap = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(20)));
        setReports(
          repSnap.docs.map((d) => ({
            id: d.id,
            targetType: String(d.data().targetType || ''),
            articleId: String(d.data().articleId || ''),
            reason: String(d.data().reason || ''),
            status: String(d.data().status || 'open'),
          }))
        );
        const logSnap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(15)));
        setAuditLogs(
          logSnap.docs.map((d) => ({
            id: d.id,
            action: String(d.data().action || ''),
            actorEmail: String(d.data().actorEmail || ''),
            summary: String(d.data().summary || ''),
          }))
        );
      } catch (err) {
        console.warn('Admin data load skipped:', err);
      }
    }
    void loadAdminCollections();
  }, [isAdmin]);

  // Render live NEGM NEWS Watermark onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseImg = new Image();
    const logoImg = new Image();
    baseImg.crossOrigin = 'anonymous';
    logoImg.crossOrigin = 'anonymous';

    let loaded = 0;
    const drawComposite = () => {
      loaded += 1;
      if (loaded < 2) return;
      const w = 960;
      const h = 540;
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(baseImg, 0, 0, w, h);

      const badgeW = w * wmScale;
      const badgeH = badgeW * 0.42;
      const pad = 24;
      const x = wmCorner.includes('right') ? w - badgeW - pad : pad;
      const y = wmCorner.includes('bottom') ? h - badgeH - pad : pad;

      ctx.save();
      ctx.globalAlpha = wmOpacity;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x, y, badgeW, badgeH);
      const logoSize = badgeH * 0.72;
      ctx.drawImage(logoImg, x + 8, y + (badgeH - logoSize) / 2, logoSize, logoSize);
      ctx.fillStyle = '#d4af37';
      ctx.font = `700 ${Math.max(12, Math.round(badgeH * 0.32))}px "Cairo", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText('NEGM NEWS', x + logoSize + 14, y + badgeH / 2);
      ctx.restore();
    };

    baseImg.onload = drawComposite;
    logoImg.onload = drawComposite;
    baseImg.src = baseImageSrc;
    logoImg.src = '/src/assets/images/negm_brand_emblem_1796829976322.jpg';
  }, [baseImageSrc, wmCorner, wmOpacity, wmScale]);

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setBaseImageSrc(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function downloadWatermarkedPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `negm-news-watermarked-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function handlePublishArticle(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !isAdmin) return;
    const slugId = `art_${Date.now()}`;
    try {
      await setDoc(doc(db, 'articles', slugId), {
        title: newTitle.trim(),
        summary: newContent.trim().slice(0, 280),
        content: newContent.trim(),
        category: newCategory,
        language,
        status: newStatus,
        isBreaking,
        imageUrl: '',
        sourceName: newSourceName.trim(),
        sourceUrl: newSourceUrl.trim(),
        dedupeHash: slugId,
        locationName: 'Cairo, Egypt',
        latitude: 30.0444,
        longitude: 31.2357,
        viewCount: 0,
        readMinutes: Math.max(1, Math.ceil(newContent.split(/\s+/).length / 180)),
        authorId: user.uid,
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        actorId: user.uid,
        actorEmail: user.email || '',
        action: `ARTICLE_${newStatus.toUpperCase()}`,
        targetPath: `articles/${slugId}`,
        summary: newTitle.trim().slice(0, 120),
        createdAt: serverTimestamp(),
      });
      setNewTitle('');
      setNewContent('');
      setAdminMessage(isAr ? 'تم حفظ الخبر وتسجيله في سجل العمليات.' : 'Article saved and logged.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `articles/${slugId}`);
    }
  }

  async function saveGlobalConfig(nextComments: boolean, nextNotifs: boolean) {
    if (!user || !isAdmin) return;
    setCommentsEnabled(nextComments);
    setNotificationsEnabled(nextNotifs);
    try {
      await setDoc(doc(db, 'systemConfig', 'settings'), {
        commentsEnabled: nextComments,
        notificationsEnabled: nextNotifs,
        watermarkPosition: wmCorner,
        watermarkOpacity: wmOpacity,
        watermarkSize: wmScale,
        updatedAt: serverTimestamp(),
      });
      setAdminMessage(isAr ? 'تم تحديث إعدادات المنصة.' : 'Platform configuration saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'systemConfig/settings');
    }
  }

  async function resolveReport(reportId: string, status: 'resolved' | 'dismissed') {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status,
        updatedAt: serverTimestamp(),
      });
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  }

  const categoryChartData = CATEGORIES.filter((c) => c.id !== 'all').map((cat) => ({
    name: isAr ? cat.ar : cat.en,
    count: articles.filter((a) => a.category === cat.id).length,
  }));

  return (
    <div className="space-y-8">
      {/* KPI Strip computed from live data */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
          <div className="text-xs text-slate-500">{isAr ? 'الأخبار المتاحة الآن' : 'Active Stories'}</div>
          <div className="text-2xl font-bold font-tabular mt-1">{articles.length}</div>
        </div>
        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
          <div className="text-xs text-slate-500">{isAr ? 'الأخبار العاجلة' : 'Breaking Items'}</div>
          <div className="text-2xl font-bold font-tabular mt-1">{articles.filter((a) => a.isBreaking).length}</div>
        </div>
        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
          <div className="text-xs text-slate-500">{isAr ? 'البلاغات المفتوحة' : 'Open Reports'}</div>
          <div className="text-2xl font-bold font-tabular mt-1">{reports.filter((r) => r.status === 'open').length}</div>
        </div>
        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
          <div className="text-xs text-slate-500">{isAr ? 'صلاحية الإدارة' : 'Admin Status'}</div>
          <div className="text-sm font-bold mt-2 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            {isAdmin ? (isAr ? 'مفعّل' : 'Verified') : (isAr ? 'مقيد' : 'Restricted')}
          </div>
        </div>
      </div>

      {/* Category Distribution Chart */}
      <section className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-4">
        <h3 className="font-bold text-base">
          {isAr ? 'توزيع الأخبار حسب الأقسام (بيانات حية)' : 'Live Coverage Distribution by Section'}
        </h3>
        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#d97706" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Watermark Studio (available for preview and download) */}
      <section className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base">
              {isAr ? 'استوديو العلامة المائية — NEGM NEWS' : 'NEGM NEWS Watermark Studio'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {isAr
                ? 'إضافة شعار نجم نيوز تلقائيًا مع التحكم في الموضع والحجم والشفافية.'
                : 'Apply the NEGM NEWS mark with configurable corner, size, and opacity.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 dark:border-slate-700 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              {isAr ? 'رفع صورة' : 'Upload Image'}
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={downloadWatermarkedPng}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              {isAr ? 'تنزيل PNG' : 'Download PNG'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2">
            <canvas ref={canvasRef} className="w-full rounded-xl border border-stone-200 dark:border-slate-800" />
          </div>
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold block">{isAr ? 'موضع العلامة' : 'Position'}</label>
              <select
                value={wmCorner}
                onChange={(e) => setWmCorner(e.target.value as typeof wmCorner)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
              >
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold block">
                {isAr ? 'الشفافية' : 'Opacity'}: {Math.round(wmOpacity * 100)}%
              </label>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value))}
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold block">
                {isAr ? 'الحجم' : 'Scale'}: {Math.round(wmScale * 100)}%
              </label>
              <input
                type="range"
                min={0.1}
                max={0.35}
                step={0.02}
                value={wmScale}
                onChange={(e) => setWmScale(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Role-gated Firestore Admin Management */}
      {!isAdmin ? (
        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-3">
          <h3 className="font-bold text-base">
            {isAr ? 'إدارة الأخبار والمستخدمين والبلاغات (محمي بالصلاحيات)' : 'Protected Editorial & Moderation Console'}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isAr
              ? 'هذه الأدوات محمية بقواعد أمان Firestore ومقصورة على حساب المدير المصرّح به.'
              : 'Editorial publishing, moderation, and audit controls require verified admin sign-in.'}
          </p>
          {!user && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
            >
              {isAr ? 'تسجيل الدخول بحساب الإدارة' : 'Sign in as Admin'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handlePublishArticle}
            className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-3"
          >
            <h3 className="font-bold text-base">{isAr ? 'نشر أو جدولة خبر في Firestore' : 'Publish / Schedule Article'}</h3>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={isAr ? 'عنوان الخبر' : 'Headline'}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as Exclude<NewsCategory, 'all'>)}
                className="px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
              >
                {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>
                    {isAr ? c.ar : c.en}
                  </option>
                ))}
              </select>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as 'published' | 'draft' | 'scheduled')}
                className="px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
              >
                <option value="published">{isAr ? 'نشر فوري' : 'Publish Now'}</option>
                <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                <option value="scheduled">{isAr ? 'مجدول' : 'Scheduled'}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newSourceName}
                onChange={(e) => setNewSourceName(e.target.value)}
                placeholder={isAr ? 'اسم المصدر' : 'Source Name'}
                className="px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="url"
                value={newSourceUrl}
                onChange={(e) => setNewSourceUrl(e.target.value)}
                placeholder="https://..."
                className="px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <textarea
              required
              rows={4}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder={isAr ? 'نص الخبر الكامل...' : 'Full story text...'}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
            />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={isBreaking} onChange={(e) => setIsBreaking(e.target.checked)} />
              {isAr ? 'تمييز كخبر عاجل' : 'Mark as Breaking News'}
            </label>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
            >
              {isAr ? 'حفظ ونشر الخبر' : 'Save Article'}
            </button>
            {adminMessage && <p className="text-xs text-amber-700 dark:text-amber-400">{adminMessage}</p>}
          </form>

          <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-4">
            <h3 className="font-bold text-base">{isAr ? 'التحكم العام والبلاغات وسجل العمليات' : 'Moderation, Toggles & Audit Trail'}</h3>
            <div className="flex flex-wrap gap-3 text-xs">
              <button
                type="button"
                onClick={() => saveGlobalConfig(!commentsEnabled, notificationsEnabled)}
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700"
              >
                {isAr ? 'التعليقات:' : 'Comments:'} {commentsEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => saveGlobalConfig(commentsEnabled, !notificationsEnabled)}
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700"
              >
                {isAr ? 'الإشعارات:' : 'Notifications:'} {notificationsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500">{isAr ? 'البلاغات' : 'Reports'}</div>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-400">{isAr ? 'لا توجد بلاغات حالياً.' : 'No reports yet.'}</p>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="p-2.5 rounded-lg border border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <span>{rep.targetType} · {rep.reason} ({rep.status})</span>
                    {rep.status === 'open' && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => resolveReport(rep.id, 'resolved')} className="underline">
                          Resolve
                        </button>
                        <button type="button" onClick={() => resolveReport(rep.id, 'dismissed')} className="underline">
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">{isAr ? 'سجل العمليات الإدارية' : 'Admin Audit Log'}</div>
              {auditLogs.map((log) => (
                <div key={log.id} className="text-xs font-tabular text-slate-500">
                  {log.action} · {log.summary}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
