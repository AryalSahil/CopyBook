import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText, Loader2, Plus, Upload, X } from 'lucide-react';
import { AttachmentNote } from '../types/notebook';
import { listAttachmentNotes, saveAttachmentNote } from '../lib/notebookService';
import { markdownToSafeHtml } from '../lib/sanitize';

interface Props {
  open: boolean;
  uid: string;
  notebookId: string;
  onClose: () => void;
  onInsertHtml: (html: string) => void;
}

type AnalysisMode = 'summary' | 'extract' | 'notes' | 'qa';

const ACCEPTED_EXT = '.pdf,.docx,.xlsx,.pptx';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DocumentAnalyzerDrawer: React.FC<Props> = ({
  open,
  uid,
  notebookId,
  onClose,
  onInsertHtml,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<AnalysisMode>('summary');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string>('');
  const [history, setHistory] = useState<AttachmentNote[]>([]);

  useEffect(() => {
    if (!open || !uid || !notebookId) return;
    listAttachmentNotes(uid, notebookId)
      .then(setHistory)
      .catch(() => undefined);
  }, [open, uid, notebookId]);

  if (!open) return null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const lower = f.name.toLowerCase();
    if (!['.pdf', '.docx', '.xlsx', '.pptx'].some((ext) => lower.endsWith(ext))) {
      setError('Supported formats: PDF (.pdf), Word (.docx), Excel (.xlsx), and PowerPoint (.pptx).');
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setError('Please select a file smaller than 20 MB.');
      return;
    }
    setError(null);
    setSelectedFile(f);
    setResult('');
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('Please choose a document to analyze.');
      return;
    }
    if (mode === 'qa' && !question.trim()) {
      setError('Enter a question grounded in your uploaded document.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const base64Data = await fileToBase64(selectedFile);
      const res = await fetch('/api/gemini/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.type,
          base64Data,
          mode,
          question: question.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.analysis) {
        setError(data.error || 'Document analysis failed.');
        return;
      }
      setResult(data.analysis);

      try {
        const saved = await saveAttachmentNote(uid, notebookId, {
          fileName: data.fileName || selectedFile.name,
          mimeType: data.mimeType || selectedFile.type || 'application/octet-stream',
          fileSize: data.fileSize || selectedFile.size,
          summaryText: data.analysis,
        });
        setHistory((prev) => [saved, ...prev]);
      } catch {
        // Non-blocking history save
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error analyzing document.');
    } finally {
      setBusy(false);
    }
  };

  const handleInsert = (mdText: string) => {
    const html = markdownToSafeHtml(mdText);
    onInsertHtml(html);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]">
      <div className="w-full max-w-lg bg-white dark:bg-[#161B22] h-full border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Analyze Docs & Files
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PDF, Word, Excel, or PowerPoint · Powered by Gemini Helium
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document analyzer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* File dropzone */}
          <label className="flex flex-col items-center justify-center gap-2 p-6 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50/70 dark:bg-[#0D1117] hover:bg-slate-100/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors text-center">
            {selectedFile ? (
              <>
                {selectedFile.name.toLowerCase().endsWith('.xlsx') ? (
                  <FileSpreadsheet className="w-6 h-6 text-[#1E3A5F] dark:text-blue-400" />
                ) : (
                  <FileText className="w-6 h-6 text-[#1E3A5F] dark:text-blue-400" />
                )}
                <span className="text-sm font-medium text-slate-900 dark:text-white truncate max-w-full">
                  {selectedFile.name}
                </span>
                <span className="text-xs text-slate-500 font-mono-num">
                  {formatBytes(selectedFile.size)} · Click to replace
                </span>
              </>
            ) : (
              <>
                <Upload className="w-6 h-6 text-slate-400" />
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Upload study document
                </span>
                <span className="text-xs text-slate-500">
                  .pdf, .docx, .xlsx, .pptx (up to 20 MB)
                </span>
              </>
            )}
            <input
              type="file"
              accept={ACCEPTED_EXT}
              onChange={handleFilePick}
              className="sr-only"
            />
          </label>

          {/* Mode Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Analysis task
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'summary', label: 'Summarize Key Points' },
                  { id: 'extract', label: 'Extract Structured Data' },
                  { id: 'notes', label: 'Cornell Study Notes' },
                  { id: 'qa', label: 'Ask a Question' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border text-left transition-colors ${
                    mode === item.id
                      ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-[#1E3A5F] dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {mode === 'qa' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Your question
              </label>
              <textarea
                rows={2}
                maxLength={2000}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="What are the three laws or formulas explained in Chapter 4?"
                className="w-full p-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 resize-none"
              />
            </div>
          )}

          <button
            type="button"
            disabled={busy || !selectedFile}
            onClick={handleAnalyze}
            className="w-full h-10 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {busy ? 'Analyzing document...' : 'Analyze Document'}
          </button>

          {/* Current Result */}
          {result && (
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-[#0D1117] border-b border-slate-200 dark:border-slate-700">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Analysis Result
                </span>
                <button
                  type="button"
                  onClick={() => handleInsert(result)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-md whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Insert on Page
                </button>
              </div>
              <div
                className="p-4 text-sm text-slate-800 dark:text-slate-200 notebook-editable leading-relaxed max-h-80 overflow-y-auto bg-white dark:bg-[#161B22]"
                dangerouslySetInnerHTML={{ __html: markdownToSafeHtml(result) }}
              />
            </div>
          )}

          {/* Saved History for this Notebook */}
          {history.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Previous analyses in this notebook
              </h3>
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0D1117] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.fileName}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-num">
                      {formatBytes(item.fileSize)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setResult(item.summaryText)}
                      className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded hover:bg-white dark:hover:bg-slate-800"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInsert(item.summaryText)}
                      className="px-2 py-1 text-[11px] font-medium text-white bg-[#1E3A5F] rounded hover:bg-[#162C49]"
                    >
                      Insert
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
