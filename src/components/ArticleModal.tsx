import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ExternalLink,
  Flag,
  MessageSquare,
  Share2,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  collection,
  addDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  limit,
  doc,
  updateDoc,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, type User } from '../lib/firebase';
import type { AiAnalysis, Article, FontPreset, ImageQuality, Language } from '../types/news';

interface CommentRecord {
  id: string;
  userId: string;
  userName: string;
  body: string;
  likesCount: number;
  parentCommentId?: string;
}

interface ArticleModalProps {
  article: Article | null;
  allArticles: Article[];
  language: Language;
  imageQuality: ImageQuality;
  fontPreset: FontPreset;
  fontScale: number;
  user: User | null;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (article: Article) => void;
  onRequireAuth: () => void;
}

export function ArticleModal({
  article,
  allArticles,
  language,
  imageQuality,
  fontPreset,
  fontScale: globalFontScale,
  user,
  isSaved,
  onClose,
  onToggleSave,
  onRequireAuth,
}: ArticleModalProps) {
  const isAr = language === 'ar';
  const [readerMode, setReaderMode] = useState(false);
  const [fontScale, setFontScale] = useState(globalFontScale);
  const [revealImageOverride, setRevealImageOverride] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [comparison, setComparison] = useState<string | null>(null);
  const [chatQuestion, setChatQuestion] = useState('');
  const [chatReply, setChatReply] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);

  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentStatus, setCommentStatus] = useState<string | null>(null);

  useEffect(() => {
    setAnalysis(null);
    setExplanation(null);
    setComparison(null);
    setChatReply(null);
    setAiError(null);
    setAudioUrl(null);
    setCommentStatus(null);
    setRevealImageOverride(false);
    setFontScale(globalFontScale);
    if (!article) return;

    const q = query(
      collection(db, 'articles', article.id, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CommentRecord[] = snap.docs
          .filter((d) => d.data().status !== 'hidden')
          .map((d) => ({
            id: d.id,
            userId: String(d.data().userId || ''),
            userName: String(d.data().userName || 'Reader'),
            body: String(d.data().body || ''),
            likesCount: Number(d.data().likesCount || 0),
            parentCommentId: d.data().parentCommentId ? String(d.data().parentCommentId) : undefined,
          }));
        setComments(list);
      },
      () => {
        // Articles fetched solely from live RSS may not yet exist as Firestore docs
        setComments([]);
      }
    );
    return unsub;
  }, [article]);

  if (!article) return null;

  async function runAnalyze() {
    if (!article) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: article.title,
          content: article.content,
          sourceName: article.sourceName,
          publishedAt: article.publishedAt,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed');
      setAnalysis(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI error');
    } finally {
      setAiBusy(false);
    }
  }

  async function runExplain() {
    if (!article) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: article.title,
          content: article.content,
          sourceName: article.sourceName,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Explain failed');
      setExplanation(data.explanation);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI error');
    } finally {
      setAiBusy(false);
    }
  }

  async function runCompare() {
    if (!article) return;
    setAiBusy(true);
    setAiError(null);
    const sameCategory = allArticles
      .filter((a) => a.category === article.category)
      .slice(0, 5)
      .map((a) => ({
        title: a.title,
        summary: a.summary,
        sourceName: a.sourceName,
        publishedAt: a.publishedAt,
      }));
    try {
      const res = await fetch('/api/ai/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: article.title, articles: sameCategory, language }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Compare failed');
      setComparison(data.comparison);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI error');
    } finally {
      setAiBusy(false);
    }
  }

  async function runChat(e: React.FormEvent) {
    e.preventDefault();
    if (!article || !chatQuestion.trim()) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: chatQuestion,
          articleTitle: article.title,
          articleContent: article.content,
          sourceName: article.sourceName,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed');
      setChatReply(data.reply);
      setChatQuestion('');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI error');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleListen() {
    if (!article) return;
    setAudioBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${article.title}. ${article.summary}`,
          language: article.language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TTS unavailable');
      setAudioUrl(`data:${data.mimeType};base64,${data.audioBase64}`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Audio generation failed');
    } finally {
      setAudioBusy(false);
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!article) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    const clean = commentText.trim();
    if (!clean) return;

    const modRes = await fetch('/api/moderation/filter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: clean }),
    });
    const modData = await modRes.json();
    if (!modData.allowed) {
      setCommentStatus(modData.flaggedReason);
      return;
    }

    const path = `articles/${article.id}/comments`;
    try {
      await addDoc(collection(db, 'articles', article.id, 'comments'), {
        articleId: article.id,
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Reader',
        userPhotoUrl: user.photoURL || '',
        body: clean,
        likesCount: 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCommentText('');
      setCommentStatus(isAr ? 'تم نشر التعليق.' : 'Comment published.');
    } catch (err) {
      setCommentStatus(
        isAr
          ? 'ملاحظة: يتطلب التعليق على خبر موجود في Firestore أن يكون المقال منشوراً في قاعدة البيانات وبحساب بريد مُفعّل.'
          : 'Note: Firestore comments require the article to be published in Firestore and a verified email.'
      );
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // surfaced politely in UI status
      }
    }
  }

  async function handleLikeComment(commentId: string) {
    if (!article || !user) {
      onRequireAuth();
      return;
    }
    try {
      await updateDoc(doc(db, 'articles', article.id, 'comments', commentId), {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore if permission/non-persisted
    }
  }

  async function handleReport(targetType: 'article' | 'comment', targetId: string) {
    if (!article || !user) {
      onRequireAuth();
      return;
    }
    try {
      await addDoc(collection(db, 'reports'), {
        targetType,
        targetId,
        articleId: article.id,
        reporterId: user.uid,
        reason: targetType === 'article' ? 'Article error or broken source link' : 'Inappropriate comment',
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCommentStatus(isAr ? 'تم إرسال البلاغ لمراجعة الإدارة.' : 'Report submitted for moderation.');
    } catch {
      setCommentStatus(isAr ? 'تعذر إرسال البلاغ حاليًا.' : 'Could not submit report.');
    }
  }

  async function handleShare() {
    if (!article) return;
    if (navigator.share) {
      await navigator.share({ title: article.title, url: article.sourceUrl }).catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(`${article.title}\n${article.sourceUrl}`);
      setCommentStatus(isAr ? 'تم نسخ رابط الخبر.' : 'Article link copied.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs overflow-y-auto p-4 md:p-8">
      <div className={`max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden font-preset-${fontPreset}`}>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-amber-700 dark:text-amber-400">{article.sourceName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-tabular">{new Date(article.publishedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReaderMode((r) => !r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                readerMode
                  ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 border-transparent'
                  : 'border-stone-300 dark:border-slate-700'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 inline me-1" />
              {isAr ? 'وضع القراءة' : 'Reader Mode'}
            </button>
            <button
              type="button"
              onClick={() => setFontScale((s) => (s >= 1.35 ? 1 : Number((s + 0.15).toFixed(2))))}
              className="px-2.5 py-1.5 text-xs font-bold border border-stone-300 dark:border-slate-700 rounded-lg"
            >
              A+
            </button>
            <button
              type="button"
              onClick={() => onToggleSave(article)}
              className="p-2 rounded-lg border border-stone-300 dark:border-slate-700"
              aria-label="Save article"
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-amber-500 text-amber-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="p-2 rounded-lg border border-stone-300 dark:border-slate-700"
              aria-label="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          {!readerMode && article.imageUrl && (imageQuality !== 'low' || revealImageOverride) && (
            <img
              src={article.imageUrl}
              alt={article.title}
              loading={imageQuality === 'medium' ? 'lazy' : 'eager'}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-64 md:h-80 object-cover rounded-xl bg-stone-100 dark:bg-slate-800"
            />
          )}

          {!readerMode && article.imageUrl && imageQuality === 'low' && !revealImageOverride && (
            <button
              type="button"
              onClick={() => setRevealImageOverride(true)}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-stone-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800/60"
            >
              {isAr ? 'وضع توفير البيانات مفعل — اضغط لتحميل صورة الخبر' : 'Data Saver active — Tap to load article image'}
            </button>
          )}

          <h1
            className="font-editorial text-2xl md:text-3xl font-bold leading-snug text-slate-900 dark:text-slate-50"
            style={{ fontSize: `${1.75 * fontScale}rem` }}
          >
            {article.title}
          </h1>

          {/* Listen & Source actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleListen}
              disabled={audioBusy}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              {audioBusy
                ? isAr ? 'جاري التجهيز الصوتي...' : 'Generating Audio...'
                : isAr ? 'استمع للخبر' : 'Listen to Article'}
            </button>

            <a
              href={article.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2 whitespace-nowrap hover:bg-stone-100 dark:hover:bg-slate-800"
            >
              <ExternalLink className="w-4 h-4" />
              {isAr ? 'رابط المصدر الأصلي' : 'Original Source'}
            </a>

            <button
              type="button"
              onClick={() => handleReport('article', article.id)}
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
            >
              <Flag className="w-3.5 h-3.5" />
              {isAr ? 'إبلاغ عن خطأ' : 'Report Error'}
            </button>
          </div>

          {audioUrl && (
            <audio controls autoPlay src={audioUrl} className="w-full" />
          )}

          <p
            className="leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line max-w-prose"
            style={{ fontSize: `${1.05 * fontScale}rem` }}
          >
            {article.content}
          </p>

          {/* Negm AI Assistant */}
          {!readerMode && (
            <section className="border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950/60 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="font-bold text-sm">
                    {isAr ? 'مساعد نجم للذكاء الاصطناعي' : 'Negm AI Assistant'}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={runAnalyze}
                    disabled={aiBusy}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-800 text-white whitespace-nowrap"
                  >
                    {isAr ? 'تلخيص واستخراج الحقائق' : 'Summarize & Extract'}
                  </button>
                  <button
                    type="button"
                    onClick={runExplain}
                    disabled={aiBusy}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 dark:border-slate-700 whitespace-nowrap"
                  >
                    {isAr ? 'اشرح لي الخبر' : 'Explain Simply'}
                  </button>
                  <button
                    type="button"
                    onClick={runCompare}
                    disabled={aiBusy}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 dark:border-slate-700 whitespace-nowrap"
                  >
                    {isAr ? 'مقارنة التغطيات' : 'Compare Coverage'}
                  </button>
                </div>
              </div>

              {aiError && <p className="text-xs text-red-600 dark:text-red-400">{aiError}</p>}

              {analysis && (
                <div className="space-y-2 text-sm">
                  {analysis.shortHeadline && <p className="font-bold">{analysis.shortHeadline}</p>}
                  {analysis.seoDescription && <p className="text-slate-600 dark:text-slate-400 text-xs">{analysis.seoDescription}</p>}
                  {analysis.bulletSummary && (
                    <ul className="list-disc ps-5 space-y-1 text-xs">
                      {analysis.bulletSummary.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {analysis.keyEntities && analysis.keyEntities.length > 0 && (
                    <p className="text-xs text-slate-500">
                      {isAr ? 'الأسماء والجهات:' : 'Entities:'} {analysis.keyEntities.join(' · ')}
                    </p>
                  )}
                  {analysis.keyDates && analysis.keyDates.length > 0 && (
                    <p className="text-xs text-slate-500">
                      {isAr ? 'التواريخ:' : 'Dates:'} {analysis.keyDates.join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {explanation && (
                <div className="text-sm whitespace-pre-line border-t border-stone-200 dark:border-slate-800 pt-3">
                  {explanation}
                </div>
              )}

              {comparison && (
                <div className="text-sm whitespace-pre-line border-t border-stone-200 dark:border-slate-800 pt-3">
                  {comparison}
                </div>
              )}

              <form onSubmit={runChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatQuestion}
                  onChange={(e) => setChatQuestion(e.target.value)}
                  placeholder={isAr ? 'اسأل مساعد نجم عن هذا الخبر...' : 'Ask Negm Assistant about this story...'}
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={aiBusy}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white whitespace-nowrap"
                >
                  {isAr ? 'اسأل' : 'Ask'}
                </button>
              </form>
              {chatReply && <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{chatReply}</p>}
            </section>
          )}

          {/* Comments */}
          {!readerMode && (
            <section className="space-y-4 pt-2 border-t border-stone-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                <h3 className="font-bold text-sm">
                  {isAr ? `التعليقات (${comments.length})` : `Comments (${comments.length})`}
                </h3>
              </div>

              <form onSubmit={handlePostComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    user
                      ? isAr ? 'اكتب تعليقًا محترمًا...' : 'Write a comment...'
                      : isAr ? 'سجّل الدخول للتعليق...' : 'Sign in to comment...'
                  }
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap"
                >
                  {isAr ? 'نشر' : 'Post'}
                </button>
              </form>

              {commentStatus && <p className="text-xs text-amber-700 dark:text-amber-400">{commentStatus}</p>}

              <div className="space-y-3">
                {comments.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{c.userName}</span>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <button type="button" onClick={() => handleLikeComment(c.id)} className="hover:text-amber-600">
                          {isAr ? 'إعجاب' : 'Like'} ({c.likesCount})
                        </button>
                        <button type="button" onClick={() => handleReport('comment', c.id)} className="hover:text-red-600">
                          {isAr ? 'إبلاغ' : 'Report'}
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{c.body}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
