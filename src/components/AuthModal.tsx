import { useState } from 'react';
import { X } from 'lucide-react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  syncUserProfileDoc,
} from '../lib/firebase';
import type { Language } from '../types/news';

interface AuthModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
}

export function AuthModal({ open, language, onClose }: AuthModalProps) {
  const isAr = language === 'ar';
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  async function handleGoogle() {
    setBusy(true);
    setFeedback(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncUserProfileDoc(cred.user, language);
      onClose();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (mode === 'signin') {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await syncUserProfileDoc(cred.user, language);
        onClose();
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await syncUserProfileDoc(cred.user, language);
        setFeedback(isAr ? 'تم إنشاء الحساب بنجاح.' : 'Account created successfully.');
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setFeedback(isAr ? 'تم إرسال رابط استعادة كلمة المرور.' : 'Password reset email sent.');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Authentication error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {mode === 'signin'
              ? isAr ? 'تسجيل الدخول إلى نجم نيوز' : 'Sign in to NEGM NEWS'
              : mode === 'signup'
              ? isAr ? 'إنشاء حساب قارئ جديد' : 'Create Reader Account'
              : isAr ? 'استعادة كلمة المرور' : 'Reset Password'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full py-2.5 px-4 border border-stone-300 dark:border-slate-700 rounded-lg text-sm font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
        >
          {isAr ? 'المتابعة بحساب Google' : 'Continue with Google'}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-stone-200 dark:border-slate-800" />
          <span className="px-3 text-xs text-slate-400">{isAr ? 'أو بالبريد' : 'or email'}</span>
          <div className="flex-grow border-t border-stone-200 dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={isAr ? 'البريد الإلكتروني' : 'Email address'}
            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent text-sm"
          />
          {mode !== 'reset' && (
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isAr ? 'كلمة المرور (6 أحرف فأكثر)' : 'Password (min 6 chars)'}
              className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent text-sm"
            />
          )}

          {feedback && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{feedback}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            {busy
              ? isAr ? 'جاري التنفيذ...' : 'Processing...'
              : mode === 'signin'
              ? isAr ? 'دخول' : 'Sign In'
              : mode === 'signup'
              ? isAr ? 'تسجيل' : 'Create Account'
              : isAr ? 'إرسال رابط الاستعادة' : 'Send Reset Link'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <button
            type="button"
            onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
            className="hover:underline"
          >
            {mode === 'signin'
              ? isAr ? 'إنشاء حساب جديد' : 'Create account'
              : isAr ? 'العودة لتسجيل الدخول' : 'Back to sign in'}
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === 'reset' ? 'signin' : 'reset')}
            className="hover:underline"
          >
            {mode === 'reset'
              ? isAr ? 'تسجيل الدخول' : 'Sign in'
              : isAr ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
          </button>
        </div>
      </div>
    </div>
  );
}
