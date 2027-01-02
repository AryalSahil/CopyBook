import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileDown, Loader2, Printer, X } from 'lucide-react';
import { Notebook, NotebookPage } from '../types/notebook';
import { generateNotebookPdf } from '../lib/pdfExporter';
import { recordPdfExportForUser } from '../lib/adminService';

interface Props {
  open: boolean;
  uid?: string;
  notebook: Notebook;
  pages: NotebookPage[];
  defaultPaperStyle?: 'white' | 'dark';
  onClose: () => void;
}

type RangeMode = 'all' | 'selected' | 'custom';

function parseCustomRange(expr: string, maxPage: number): number[] {
  const result = new Set<number>();
  const parts = expr.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const rangeMatch = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(maxPage, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(maxPage, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) result.add(i);
    } else if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      if (n >= 1 && n <= maxPage) result.add(n);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export const PdfExportModal: React.FC<Props> = ({
  open,
  uid,
  notebook,
  pages,
  defaultPaperStyle = 'white',
  onClose,
}) => {
  const [rangeMode, setRangeMode] = useState<RangeMode>('all');
  const [selectedSet, setSelectedSet] = useState<number[]>([]);
  const [customExpr, setCustomExpr] = useState('');
  const [includeCover, setIncludeCover] = useState(notebook.includeCover);
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [paperStyle, setPaperStyle] = useState<'white' | 'dark'>(defaultPaperStyle);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('CopyBook.pdf');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setIncludeCover(notebook.includeCover);
    setPaperStyle(defaultPaperStyle);
    setRangeMode('all');
    setSelectedSet(pages.map((p) => p.pageNumber));
    setCustomExpr(pages.length > 1 ? `1-${pages.length}` : '1');
    setError(null);
  }, [open, notebook.includeCover, pages, defaultPaperStyle]);

  const effectivePages = useMemo(() => {
    if (rangeMode === 'all') return pages.map((p) => p.pageNumber);
    if (rangeMode === 'selected') {
      return [...selectedSet].sort((a, b) => a - b);
    }
    return parseCustomRange(customExpr, Math.max(1, pages.length));
  }, [rangeMode, pages, selectedSet, customExpr]);

  useEffect(() => {
    if (!open) return;
    if (effectivePages.length === 0) {
      setError('Select at least one valid page to export.');
      return;
    }
    setError(null);
    let cancelled = false;
    let localUrl: string | null = null;
    const timer = setTimeout(async () => {
      setGenerating(true);
      try {
        const res = await generateNotebookPdf({
          notebook,
          pages,
          selectedPageNumbers: effectivePages,
          includeCover,
          includePageNumbers,
          paperStyle,
        });
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        localUrl = res.url;
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return res.url;
        });
        setBlob(res.blob);
        setFileName(res.fileName);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to build PDF preview.');
        }
      } finally {
        if (!cancelled) setGenerating(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (localUrl) {
        // Keep active URL until replaced or unmounted
      }
    };
  }, [open, notebook, pages, effectivePages, includeCover, includePageNumbers, paperStyle]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const togglePage = (num: number) => {
    setSelectedSet((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num]
    );
  };

  const handleDownload = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (uid) {
      void recordPdfExportForUser(uid);
    }
  };

  const handlePrint = () => {
    if (!previewUrl) return;
    const iframe = document.getElementById('copybook-pdf-preview-frame') as HTMLIFrameElement | null;
    if (iframe?.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } else {
      handleDownload();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-[2px]">
      <div className="bg-white dark:bg-[#161B22] rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileDown className="w-5 h-5 text-[#1E3A5F] dark:text-blue-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                Export PDF — {notebook.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                {notebook.paperSize} vector document · {effectivePages.length}{' '}
                {effectivePages.length === 1 ? 'page' : 'pages'}
                {includeCover ? ' + cover' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Split */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* Options Panel */}
          <div className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-5 overflow-y-auto space-y-5 shrink-0">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Pages to export
              </label>
              <div className="space-y-1.5">
                {(
                  [
                    { id: 'all', label: `Entire notebook (${pages.length} pages)` },
                    { id: 'selected', label: 'Selected pages' },
                    { id: 'custom', label: 'Custom page range' },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      rangeMode === opt.id
                        ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="pdfRangeMode"
                      checked={rangeMode === opt.id}
                      onChange={() => setRangeMode(opt.id)}
                      className="text-[#1E3A5F] focus:ring-blue-600"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            {rangeMode === 'selected' && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-slate-500">Pick pages</span>
                  <div className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedSet(pages.map((p) => p.pageNumber))}
                      className="text-[#1E3A5F] dark:text-blue-400 hover:underline"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedSet([])}
                      className="text-slate-500 hover:underline"
                    >
                      None
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1.5 max-h-40 overflow-y-auto p-1">
                  {pages.map((pg) => {
                    const checked = selectedSet.includes(pg.pageNumber);
                    return (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => togglePage(pg.pageNumber)}
                        className={`h-8 rounded-md text-xs font-mono-num font-medium border transition-colors ${
                          checked
                            ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                            : 'bg-white dark:bg-[#0D1117] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {pg.pageNumber}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {rangeMode === 'custom' && (
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Example: 1-3, 5
                </label>
                <input
                  type="text"
                  value={customExpr}
                  onChange={(e) => setCustomExpr(e.target.value)}
                  placeholder="1-3, 5"
                  className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Paper style
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaperStyle('white')}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      paperStyle === 'white'
                        ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-[#1E3A5F] dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    Classic White
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperStyle('dark')}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      paperStyle === 'dark'
                        ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-[#1E3A5F] dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    Dark Paper
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Include notebook cover page</span>
                <input
                  type="checkbox"
                  checked={includeCover}
                  onChange={(e) => setIncludeCover(e.target.checked)}
                  className="rounded border-slate-300 text-[#1E3A5F] focus:ring-blue-600"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Include page numbers</span>
                <input
                  type="checkbox"
                  checked={includePageNumbers}
                  onChange={(e) => setIncludePageNumbers(e.target.checked)}
                  className="rounded border-slate-300 text-[#1E3A5F] focus:ring-blue-600"
                />
              </label>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <button
                type="button"
                disabled={!blob || generating || effectivePages.length === 0}
                onClick={handleDownload}
                className="w-full h-10 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
              <button
                type="button"
                disabled={!previewUrl || generating || effectivePages.length === 0}
                onClick={handlePrint}
                className="w-full h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Generated directly as a crisp vector PDF preserving ruled blue lines, red margin, tables, images, formatting, and page breaks.
            </p>
          </div>

          {/* Live PDF Preview Pane */}
          <div className="flex-1 bg-slate-200/70 dark:bg-[#0A0E13] relative min-h-[320px] flex flex-col">
            {generating && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-200/60 dark:bg-[#0A0E13]/70 backdrop-blur-[1px]">
                <div className="flex items-center gap-2.5 bg-white dark:bg-[#161B22] px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm text-sm text-slate-700 dark:text-slate-200">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F] dark:text-blue-400" />
                  Rendering vector PDF preview...
                </div>
              </div>
            )}
            {previewUrl ? (
              <iframe
                id="copybook-pdf-preview-frame"
                title="CopyBook PDF Preview"
                src={`${previewUrl}#toolbar=1&navpanes=0`}
                className="w-full h-full border-0 flex-1"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                Preparing preview...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
