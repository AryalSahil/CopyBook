import React, { useState } from 'react';
import { Camera, Image as ImageIcon, Link2, Loader2, Upload, Wand2, X } from 'lucide-react';
import { ASPECT_RATIOS, ImageAspectRatio } from '../types/notebook';
import { isSafeImageSrc } from '../lib/sanitize';

interface Props {
  open: boolean;
  onClose: () => void;
  onInsert: (src: string, alt: string) => void;
}

type Tab = 'upload' | 'generate' | 'url';

const RATIO_BOX: Record<ImageAspectRatio, { w: number; h: number }> = {
  '1:1': { w: 18, h: 18 },
  '2:3': { w: 14, h: 21 },
  '3:2': { w: 21, h: 14 },
  '3:4': { w: 15, h: 20 },
  '4:3': { w: 20, h: 15 },
  '9:16': { w: 12, h: 21 },
  '16:9': { w: 22, h: 12 },
  '21:9': { w: 24, h: 10 },
};

function compressImageFile(file: File, maxDim = 920): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const ImageInsertModal: React.FC<Props> = ({ open, onClose, onInsert }) => {
  const [tab, setTab] = useState<Tab>('upload');
  const [urlInput, setUrlInput] = useState('');
  const [altText, setAltText] = useState('');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>('4:3');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await compressImageFile(file);
      onInsert(dataUrl, altText.trim() || file.name.replace(/\.[^.]+$/, ''));
      setAltText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('Describe the diagram or illustration you want to generate.');
      return;
    }
    setError(null);
    setGeneratedUrl(null);
    setBusy(true);
    try {
      const res = await fetch('/api/gemini/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          imageSize,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        setError(
          data.error ||
            'Could not generate image. Ensure a billing-enabled Gemini API key is configured in Settings > Secrets.'
        );
        return;
      }
      setGeneratedUrl(data.imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error generating image.');
    } finally {
      setBusy(false);
    }
  };

  const handleInsertUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeImageSrc(urlInput) || urlInput.startsWith('data:')) {
      setError('Please enter a valid http:// or https:// image URL.');
      return;
    }
    onInsert(urlInput.trim(), altText.trim() || 'Notebook image');
    setUrlInput('');
    setAltText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]">
      <div className="bg-white dark:bg-[#161B22] rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400" />
            Insert Image or Diagram
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg">
            {(
              [
                { id: 'upload', label: 'Upload File', icon: Upload },
                { id: 'generate', label: 'Generate Diagram', icon: Wand2 },
                { id: 'url', label: 'Image URL', icon: Link2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setError(null);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === id
                    ? 'bg-white dark:bg-[#1E242E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              {error}
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Caption / Alt text <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder="e.g. Cell mitosis diagram"
                  className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col items-center justify-center gap-2 py-8 px-4 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50/70 dark:bg-[#0D1117] hover:bg-slate-100/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors text-center">
                  {busy ? (
                    <Loader2 className="w-6 h-6 text-[#1E3A5F] animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6 text-slate-400" />
                  )}
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {busy ? 'Optimizing...' : 'Gallery / Device'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    PNG, JPG, WebP, or GIF
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    disabled={busy}
                    className="sr-only"
                  />
                </label>

                <label className="flex flex-col items-center justify-center gap-2 py-8 px-4 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50/70 dark:bg-[#0D1117] hover:bg-slate-100/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors text-center">
                  {busy ? (
                    <Loader2 className="w-6 h-6 text-[#1E3A5F] animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-[#1E3A5F] dark:text-blue-400" />
                  )}
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Take Photo
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Use phone camera for notes &amp; boards
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    disabled={busy}
                    className="sr-only"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500 text-center">
                Images are auto-resized cleanly for ruled notebook pages &amp; crisp PDF export.
              </p>
            </div>
          )}

          {tab === 'generate' && (
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Diagram or illustration prompt
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Clean textbook line diagram of a plant cell showing nucleus, chloroplasts, and cell wall on white paper"
                  className="w-full p-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 resize-none"
                />
              </div>

              {/* Aspect Ratio Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Aspect ratio
                  </span>
                  <div className="flex items-center gap-1">
                    {(['1K', '2K', '4K'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setImageSize(sz)}
                        className={`px-2 py-0.5 text-[11px] font-mono-num rounded border transition-colors ${
                          imageSize === sz
                            ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                            : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {ASPECT_RATIOS.map((ratio) => {
                    const box = RATIO_BOX[ratio];
                    const active = aspectRatio === ratio;
                    return (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setAspectRatio(ratio)}
                        className={`flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-lg border transition-colors ${
                          active
                            ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-[#1E3A5F] dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="h-6 flex items-center justify-center">
                          <span
                            className={`rounded-[2px] border-[1.5px] ${
                              active
                                ? 'border-[#1E3A5F] dark:border-blue-400 bg-blue-100/50 dark:bg-blue-900/40'
                                : 'border-slate-400'
                            }`}
                            style={{ width: box.w, height: box.h }}
                          />
                        </div>
                        <span className="text-[11px] font-mono-num font-medium">{ratio}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {generatedUrl && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-[#0D1117]">
                  <img
                    src={generatedUrl}
                    alt={prompt}
                    referrerPolicy="no-referrer"
                    className="max-h-48 mx-auto rounded object-contain"
                  />
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onInsert(generatedUrl, prompt.trim().slice(0, 80));
                        onClose();
                      }}
                      className="px-4 py-1.5 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-lg"
                    >
                      Insert onto page
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-500">
                  Uses gemini-nano-banana-3 (requires paid API key)
                </span>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 text-white rounded-lg flex items-center gap-2 whitespace-nowrap"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Generate
                </button>
              </div>
            </form>
          )}

          {tab === 'url' && (
            <form onSubmit={handleInsertUrl} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Image URL (https://)
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/diagram.png"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Alt text
                </label>
                <input
                  type="text"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder="Diagram description"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-lg whitespace-nowrap"
                >
                  Insert Image
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
