import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { Language } from '../types/news';

interface DigestViewProps {
  language: Language;
}

export function DigestView({ language }: DigestViewProps) {
  const isAr = language === 'ar';
  const [edition, setEdition] = useState<'morning' | 'evening'>('morning');
  const [digestText, setDigestText] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ generatedAt: string; articleCount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generateDigest(targetEdition: 'morning' | 'evening') {
    setEdition(targetEdition);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edition: targetEdition, language }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Digest generation failed');
      setDigestText(data.digest);
      setMeta({ generatedAt: data.generatedAt, articleCount: data.articleCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build digest');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 md:p-8 space-y-4">
        <h2 className="font-editorial text-2xl font-bold">
          {isAr ? 'ملخص اليوم والنشرة الصباحية والمسائية' : 'Daily Digest — Morning & Evening Briefings'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {isAr
            ? 'تجميع أهم أخبار اليوم من المصادر الحية المتصلة في صفحة واحدة مع الحفاظ على نسبة كل خبر لمصدره الأصلي.'
            : 'Synthesizes today’s verified headlines into a single concise briefing with strict source attribution.'}
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => generateDigest('morning')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 ${
              edition === 'morning'
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                : 'border border-stone-300 dark:border-slate-700'
            }`}
          >
            <Sun className="w-4 h-4" />
            {isAr ? 'توليد النشرة الصباحية' : 'Generate Morning Briefing'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => generateDigest('evening')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 ${
              edition === 'evening'
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                : 'border border-stone-300 dark:border-slate-700'
            }`}
          >
            <Moon className="w-4 h-4" />
            {isAr ? 'توليد النشرة المسائية' : 'Generate Evening Briefing'}
          </button>
        </div>

        {busy && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            {isAr ? 'جاري إعداد النشرة عبر مساعد نجم...' : 'Compiling briefing via Negm Assistant...'}
          </p>
        )}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        {digestText && (
          <div className="pt-4 border-t border-stone-200 dark:border-slate-800 space-y-3">
            {meta && (
              <div className="text-xs text-slate-500 font-tabular">
                {isAr
                  ? `تم التوليد من ${meta.articleCount} خبرًا · ${new Date(meta.generatedAt).toLocaleString('ar-EG')}`
                  : `Compiled from ${meta.articleCount} articles · ${new Date(meta.generatedAt).toLocaleString('en-US')}`}
              </div>
            )}
            <div className="text-sm leading-relaxed whitespace-pre-line">{digestText}</div>
          </div>
        )}
      </div>
    </div>
  );
}
