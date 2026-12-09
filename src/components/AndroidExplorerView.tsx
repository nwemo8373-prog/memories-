import { useEffect, useState } from 'react';
import { Copy, FileCode2 } from 'lucide-react';
import type { Language } from '../types/news';

interface AndroidExplorerViewProps {
  language: Language;
}

export function AndroidExplorerView({ language }: AndroidExplorerViewProps) {
  const isAr = language === 'ar';
  const [files, setFiles] = useState<string[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('.github/workflows/build-apk.yml');
  const [fileContent, setFileContent] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/project-files')
      .then((r) => r.json())
      .then((data) => {
        const list: string[] = data.files || [];
        setFiles(list);
        if (list.length > 0 && !list.includes(selectedPath)) {
          setSelectedPath(list[0]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    fetch(`/api/project-file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((data) => setFileContent(data.content || ''))
      .catch(() => setFileContent(''));
  }, [selectedPath]);

  async function handleCopy() {
    if (!navigator.clipboard) return;
    await navigator.clipboard.writeText(fileContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-6">
      <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-2">
        <h2 className="font-editorial text-xl font-bold">
          {isAr
            ? 'مستعرض مشروع أندرويد (Kotlin + Jetpack Compose) وملفات GitHub Actions'
            : 'Android Project Explorer (Kotlin + Jetpack Compose + GitHub Actions)'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {isAr
            ? 'جميع ملفات Gradle وKotlin وCloud Functions وملف .github/workflows/build-apk.yml جاهزة داخل المستودع للبناء التلقائي على GitHub.'
            : 'All Gradle, Kotlin, Cloud Functions, Firestore rules, and GitHub Actions workflow files are included in the repository root.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 max-h-[540px] overflow-y-auto space-y-1">
          {files.map((filePath) => (
            <button
              key={filePath}
              type="button"
              onClick={() => setSelectedPath(filePath)}
              className={`w-full text-start px-3 py-2 rounded-lg text-xs font-tabular flex items-center gap-2 ${
                selectedPath === filePath
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold'
                  : 'hover:bg-stone-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{filePath}</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 border border-stone-200 dark:border-slate-800 bg-slate-950 text-slate-100 rounded-xl overflow-hidden flex flex-col max-h-[540px]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <span className="text-xs font-tabular text-amber-400 truncate">{selectedPath}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="p-4 text-xs font-tabular overflow-auto leading-relaxed flex-1" dir="ltr">
            {fileContent}
          </pre>
        </div>
      </div>
    </div>
  );
}
