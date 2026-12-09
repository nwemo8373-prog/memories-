import { Image as ImageIcon, Moon, Sun, Type as TypeIcon, X } from 'lucide-react';
import type { FontPreset, ImageQuality, Language } from '../types/news';

interface SettingsModalProps {
  open: boolean;
  language: Language;
  darkMode: boolean;
  imageQuality: ImageQuality;
  fontPreset: FontPreset;
  fontScale: number;
  onClose: () => void;
  onChangeLanguage: (lang: Language) => void;
  onToggleDarkMode: () => void;
  onChangeImageQuality: (q: ImageQuality) => void;
  onChangeFontPreset: (f: FontPreset) => void;
  onChangeFontScale: (scale: number) => void;
}

export function SettingsModal({
  open,
  language,
  darkMode,
  imageQuality,
  fontPreset,
  fontScale,
  onClose,
  onChangeLanguage,
  onToggleDarkMode,
  onChangeImageQuality,
  onChangeFontPreset,
  onChangeFontScale,
}: SettingsModalProps) {
  if (!open) return null;
  const isAr = language === 'ar';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-6 space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-slate-800 pb-4">
          <h2 className="text-lg font-bold">
            {isAr ? 'إعدادات القراءة وجودة الصور والخطوط' : 'Reading, Image Quality & Font Settings'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Image Quality Section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ImageIcon className="w-4 h-4 text-amber-600" />
            <span>{isAr ? 'جودة عرض وتحميل الصور' : 'Image Quality & Bandwidth'}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'high', ar: 'عالية (HD)', en: 'High (HD)', descAr: 'وضوح كامل', descEn: 'Full clarity' },
                { id: 'medium', ar: 'متوسطة', en: 'Balanced', descAr: 'تحميل أسرع', descEn: 'Faster load' },
                { id: 'low', ar: 'توفير البيانات', en: 'Data Saver', descAr: 'بدون صور', descEn: 'Text only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeImageQuality(opt.id)}
                className={`p-3 rounded-lg border text-start transition-colors ${
                  imageQuality === opt.id
                    ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/30 font-semibold'
                    : 'border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800'
                }`}
              >
                <div className="text-xs font-bold">{isAr ? opt.ar : opt.en}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{isAr ? opt.descAr : opt.descEn}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Font Style & Size Section */}
        <section className="space-y-3 border-t border-stone-200 dark:border-slate-800 pt-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <TypeIcon className="w-4 h-4 text-amber-600" />
            <span>{isAr ? 'وضع الخطوط وحجم القراءة' : 'Font Family & Reading Size'}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'cairo', ar: 'Cairo عصري', en: 'Cairo Sans' },
                { id: 'amiri', ar: 'Amiri صحفي', en: 'Editorial Serif' },
                { id: 'tajawal', ar: 'Tajawal مريح', en: 'Tajawal Clean' },
              ] as const
            ).map((font) => (
              <button
                key={font.id}
                type="button"
                onClick={() => onChangeFontPreset(font.id)}
                className={`px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                  fontPreset === font.id
                    ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800'
                }`}
              >
                {isAr ? font.ar : font.en}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>{isAr ? 'حجم الخط' : 'Font Scale'}</span>
              <span className="font-tabular font-semibold">{Math.round(fontScale * 100)}%</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { scale: 0.9, labelAr: 'صغير', labelEn: 'Small' },
                { scale: 1, labelAr: 'قياسي', labelEn: 'Standard' },
                { scale: 1.15, labelAr: 'كبير', labelEn: 'Large' },
                { scale: 1.3, labelAr: 'مكبر', labelEn: 'XL' },
              ].map((s) => (
                <button
                  key={s.scale}
                  type="button"
                  onClick={() => onChangeFontScale(s.scale)}
                  className={`py-2 rounded-lg border text-xs font-semibold ${
                    Math.abs(fontScale - s.scale) < 0.03
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-transparent'
                      : 'border-stone-200 dark:border-slate-800'
                  }`}
                >
                  {isAr ? s.labelAr : s.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500 mb-1">
              {isAr ? 'معاينة فورية للخط:' : 'Live font preview:'}
            </div>
            <p style={{ fontSize: `${1 * fontScale}rem` }} className="leading-relaxed">
              {isAr
                ? 'نجم نيوز — تغطية لحظية دقيقة لأهم أحداث مصر والعالم.'
                : 'NEGM NEWS — Real-time reporting across Egypt and the world.'}
            </p>
          </div>
        </section>

        {/* Language & Theme */}
        <section className="space-y-3 border-t border-stone-200 dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{isAr ? 'لغة الواجهة (RTL / LTR)' : 'Interface Language'}</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onChangeLanguage('ar')}
                className={`px-3 py-1.5 text-xs rounded-lg border ${
                  language === 'ar' ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 border-transparent' : 'border-stone-300 dark:border-slate-700'
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`px-3 py-1.5 text-xs rounded-lg border ${
                  language === 'en' ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 border-transparent' : 'border-stone-300 dark:border-slate-700'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{isAr ? 'المظهر الليلي' : 'Theme Mode'}</span>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="px-3.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 flex items-center gap-1.5"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? (isAr ? 'التحويل للنهاري' : 'Switch to Light') : (isAr ? 'التحويل لليلي' : 'Switch to Dark')}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
