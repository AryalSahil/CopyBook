import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  COVER_PALETTES,
  CoverStyle,
  NOTEBOOK_TEMPLATES,
  Notebook,
  NotebookTemplate,
  PAPER_DIMENSIONS,
  PaperSize,
  UserProfile,
} from '../types/notebook';

interface Props {
  open: boolean;
  editingNotebook?: Notebook | null;
  profile: UserProfile | null;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    subject: string;
    description: string;
    coverColor: string;
    coverAccent: string;
    coverStyle: CoverStyle;
    template: NotebookTemplate;
    paperSize: PaperSize;
    includeCover: boolean;
    studentName: string;
    institution: string;
    semester: string;
    academicYear: string;
    fontFamily: string;
    fontSize: number;
  }) => Promise<void>;
}

const TemplateMiniPreview: React.FC<{ type: NotebookTemplate }> = ({ type }) => {
  if (type === 'ruled') {
    return (
      <div className="w-10 h-12 rounded-[3px] bg-white border border-slate-300 relative overflow-hidden shrink-0">
        <div className="absolute inset-y-0 left-2 w-px bg-red-400/70" />
        <div className="absolute top-2.5 inset-x-0 h-px bg-red-400/60" />
        {[20, 28, 36, 44].map((top) => (
          <div key={top} className="absolute inset-x-0 h-px bg-blue-300/80" style={{ top }} />
        ))}
      </div>
    );
  }
  if (type === 'grid') {
    return (
      <div
        className="w-10 h-12 rounded-[3px] bg-white border border-slate-300 shrink-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(91,145,214,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(91,145,214,0.35) 1px, transparent 1px)',
          backgroundSize: '8px 8px',
        }}
      />
    );
  }
  if (type === 'dotted') {
    return (
      <div
        className="w-10 h-12 rounded-[3px] bg-white border border-slate-300 shrink-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(100,116,139,0.55) 1px, transparent 1px)',
          backgroundSize: '8px 8px',
          backgroundPosition: '3px 3px',
        }}
      />
    );
  }
  if (type === 'cornell') {
    return (
      <div className="w-10 h-12 rounded-[3px] bg-white border border-slate-300 relative overflow-hidden shrink-0">
        <div className="absolute top-2.5 inset-x-0 h-px bg-slate-400" />
        <div className="absolute top-2.5 bottom-3 left-3 w-px bg-red-400/75" />
        <div className="absolute bottom-3 inset-x-0 h-px bg-slate-400" />
        {[18, 24, 30].map((top) => (
          <div key={top} className="absolute left-3 right-0 h-px bg-blue-300/80" style={{ top }} />
        ))}
      </div>
    );
  }
  return <div className="w-10 h-12 rounded-[3px] bg-white border border-slate-300 shrink-0" />;
};

export const CreateEditNotebookModal: React.FC<Props> = ({
  open,
  editingNotebook,
  profile,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [coverColor, setCoverColor] = useState(COVER_PALETTES[0].color);
  const [coverAccent, setCoverAccent] = useState(COVER_PALETTES[0].accent);
  const [coverStyle, setCoverStyle] = useState<CoverStyle>('classic');
  const [template, setTemplate] = useState<NotebookTemplate>('ruled');
  const [paperSize, setPaperSize] = useState<PaperSize>('A4');
  const [includeCover, setIncludeCover] = useState(true);
  const [studentName, setStudentName] = useState('');
  const [institution, setInstitution] = useState('');
  const [semester, setSemester] = useState('');
  const [academicYear, setAcademicYear] = useState('2026–2027');
  const [showCoverDetails, setShowCoverDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingNotebook) {
      setTitle(editingNotebook.title);
      setSubject(editingNotebook.subject);
      setDescription(editingNotebook.description || '');
      setCoverColor(editingNotebook.coverColor);
      setCoverAccent(editingNotebook.coverAccent);
      setCoverStyle(editingNotebook.coverStyle);
      setTemplate(editingNotebook.template);
      setPaperSize(editingNotebook.paperSize);
      setIncludeCover(editingNotebook.includeCover);
      setStudentName(editingNotebook.studentName || '');
      setInstitution(editingNotebook.institution || '');
      setSemester(editingNotebook.semester || '');
      setAcademicYear(editingNotebook.academicYear || '');
      setShowCoverDetails(
        Boolean(editingNotebook.institution || editingNotebook.semester || editingNotebook.academicYear)
      );
    } else {
      setTitle('');
      setSubject('');
      setDescription('');
      const idx = Math.floor(Math.random() * COVER_PALETTES.length);
      setCoverColor(COVER_PALETTES[idx].color);
      setCoverAccent(COVER_PALETTES[idx].accent);
      setCoverStyle('classic');
      setTemplate(profile?.defaultTemplate || 'ruled');
      setPaperSize(profile?.defaultPaperSize || 'A4');
      setIncludeCover(true);
      setStudentName(profile?.displayName || '');
      setInstitution(profile?.institution || '');
      setSemester(profile?.semester || '');
      setAcademicYear(profile?.academicYear || '2026–2027');
      setShowCoverDetails(false);
    }
  }, [open, editingNotebook, profile]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a notebook name.');
      return;
    }
    if (!subject.trim()) {
      setError('Please enter a subject name.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        subject: subject.trim(),
        description: description.trim(),
        coverColor,
        coverAccent,
        coverStyle,
        template,
        paperSize,
        includeCover,
        studentName: studentName.trim(),
        institution: institution.trim(),
        semester: semester.trim(),
        academicYear: academicYear.trim(),
        fontFamily:
          editingNotebook?.fontFamily ||
          profile?.defaultFontFamily ||
          "'Plus Jakarta Sans', system-ui, sans-serif",
        fontSize: editingNotebook?.fontSize || profile?.defaultFontSize || 15,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notebook.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]">
      <div className="bg-white dark:bg-[#161B22] rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {editingNotebook ? 'Edit Notebook & Cover' : 'Create New Copy'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto grid md:grid-cols-12 gap-6 p-6">
          {/* Left Preview Column */}
          <div className="md:col-span-4 flex flex-col items-center justify-start pt-2">
            <div
              style={{ backgroundColor: coverColor }}
              className="cover-linen relative w-48 aspect-[3/4] rounded-r-xl rounded-l-[4px] shadow-lg p-5 flex flex-col justify-between overflow-hidden"
            >
              <div className="absolute inset-y-0 left-0 w-3 bg-black/22 border-r border-white/15" />
              {coverStyle === 'banded' && (
                <div
                  className="absolute inset-y-0 right-5 w-2 opacity-80"
                  style={{ backgroundColor: coverAccent }}
                />
              )}
              {coverStyle === 'academic' && (
                <div
                  className="absolute inset-3 left-5 rounded-[3px] border opacity-45"
                  style={{ borderColor: coverAccent }}
                />
              )}
              <div className="relative z-10 pl-2">
                <span
                  className="text-[10px] font-semibold uppercase tracking-wide block truncate"
                  style={{ color: coverAccent }}
                >
                  {subject || 'Subject'}
                </span>
              </div>

              {coverStyle === 'classic' || coverStyle === 'academic' ? (
                <div className="relative z-10 ml-2 bg-white/95 rounded p-3 shadow-sm">
                  <div className="font-display font-semibold text-sm text-slate-900 leading-snug line-clamp-2">
                    {title || 'Notebook Title'}
                  </div>
                  {studentName && (
                    <div className="text-[10px] text-slate-500 mt-1 truncate">{studentName}</div>
                  )}
                </div>
              ) : (
                <div className="relative z-10 pl-2 my-auto">
                  <div className="font-display font-semibold text-base text-white leading-snug line-clamp-3">
                    {title || 'Notebook Title'}
                  </div>
                </div>
              )}

              <div className="relative z-10 pl-2 flex justify-between text-[10px] text-white/75 font-mono-num">
                <span>{template}</span>
                <span>{paperSize}</span>
              </div>
            </div>

            {/* Cover Style Switcher */}
            <div className="mt-5 w-full">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2 text-center">
                Cover style
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['classic', 'minimal', 'academic', 'banded'] as CoverStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setCoverStyle(style)}
                    className={`py-1.5 text-xs font-medium rounded-md capitalize border transition-colors ${
                      coverStyle === style
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-white dark:bg-[#1E242E] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Form Fields */}
          <div className="md:col-span-8 space-y-5">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Notebook name *
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Organic Chemistry Notes"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Subject *
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Chemistry"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Description <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Lecture notes, reaction mechanisms, and exam prep"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </div>

            {/* Cover Color Palette */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Cover color
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                {COVER_PALETTES.map((pal) => (
                  <button
                    key={pal.color}
                    type="button"
                    title={pal.name}
                    onClick={() => {
                      setCoverColor(pal.color);
                      setCoverAccent(pal.accent);
                    }}
                    style={{ backgroundColor: pal.color }}
                    className={`w-8 h-8 rounded-lg transition-transform ${
                      coverColor.toLowerCase() === pal.color.toLowerCase()
                        ? 'ring-2 ring-offset-2 ring-[#1E3A5F] dark:ring-blue-400 dark:ring-offset-[#161B22] scale-105'
                        : 'hover:scale-105'
                    }`}
                  />
                ))}
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 ml-1 cursor-pointer">
                  <input
                    type="color"
                    value={coverColor}
                    onChange={(e) => setCoverColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                  Custom
                </label>
              </div>
            </div>

            {/* Notebook Template Selector */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Page template
              </label>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {NOTEBOOK_TEMPLATES.map((tpl) => {
                  const active = template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTemplate(tpl.id)}
                      className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <TemplateMiniPreview type={tpl.id} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                          {tpl.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paper Size */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Paper size
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(['A4', 'Letter', 'B5'] as PaperSize[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setPaperSize(size)}
                    className={`py-2 px-3 rounded-lg border text-left transition-colors ${
                      paperSize === size
                        ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {PAPER_DIMENSIONS[size].label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                      {PAPER_DIMENSIONS[size].detail}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Cover Page Details */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCover}
                    onChange={(e) => setIncludeCover(e.target.checked)}
                    className="rounded border-slate-300 text-[#1E3A5F] focus:ring-blue-600"
                  />
                  Include custom cover page in notebook & PDF export
                </label>
                <button
                  type="button"
                  onClick={() => setShowCoverDetails((s) => !s)}
                  className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {showCoverDetails ? 'Hide details' : 'Customize cover info'}
                </button>
              </div>

              {showCoverDetails && (
                <div className="grid sm:grid-cols-2 gap-3 mt-4">
                  <input
                    type="text"
                    maxLength={120}
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Student name"
                    className="h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <input
                    type="text"
                    maxLength={180}
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="College / Institution"
                    className="h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="Semester (e.g. Fall 2026)"
                    className="h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <input
                    type="text"
                    maxLength={40}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="Academic year (e.g. 2026–2027)"
                    className="h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11161D]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="px-5 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            {saving
              ? 'Saving...'
              : editingNotebook
              ? 'Save Changes'
              : 'Create Copy'}
          </button>
        </div>
      </div>
    </div>
  );
};
