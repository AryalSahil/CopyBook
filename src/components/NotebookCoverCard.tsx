import React, { useState } from 'react';
import { Archive, Copy, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { Notebook } from '../types/notebook';
import { formatRelativeTime } from '../lib/notebookService';

interface Props {
  notebook: Notebook;
  onOpen: (nb: Notebook) => void;
  onEdit: (nb: Notebook) => void;
  onDuplicate: (nb: Notebook) => void;
  onToggleArchive: (nb: Notebook) => void;
  onDelete: (nb: Notebook) => void;
}

export const NotebookCoverCard: React.FC<Props> = ({
  notebook,
  onOpen,
  onEdit,
  onDuplicate,
  onToggleArchive,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const templateLabel: Record<string, string> = {
    ruled: 'Ruled',
    blank: 'Blank',
    grid: 'Grid',
    dotted: 'Dotted',
    cornell: 'Cornell',
  };

  return (
    <div className="group relative flex flex-col">
      {/* Physical Cloth Notebook Cover */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(notebook)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(notebook);
          }
        }}
        style={{ backgroundColor: notebook.coverColor }}
        className="cover-linen relative aspect-[3/4] w-full rounded-r-xl rounded-l-[4px] overflow-hidden cursor-pointer transition-transform duration-200 ease-out group-hover:-translate-y-1 shadow-[0_6px_18px_rgba(15,23,42,0.14)] group-hover:shadow-[0_12px_28px_rgba(15,23,42,0.2)] flex flex-col justify-between p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {/* Left cloth binding spine groove */}
        <div
          className="absolute inset-y-0 left-0 w-3.5 bg-black/22 border-r border-white/15 pointer-events-none"
          aria-hidden="true"
        />
        {/* Subtle top page-edge hint */}
        <div
          className="absolute top-0 right-0 bottom-0 w-1.5 bg-gradient-to-l from-white/30 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Style-specific decorative accent */}
        {notebook.coverStyle === 'banded' && (
          <div
            className="absolute inset-y-0 right-6 w-2.5 opacity-80 pointer-events-none"
            style={{ backgroundColor: notebook.coverAccent }}
            aria-hidden="true"
          />
        )}

        {notebook.coverStyle === 'academic' && (
          <div
            className="absolute inset-3.5 left-6 rounded-[3px] border pointer-events-none opacity-45"
            style={{ borderColor: notebook.coverAccent }}
            aria-hidden="true"
          />
        )}

        {/* Cover Top Row */}
        <div className="relative z-10 pl-3 flex items-start justify-between gap-2">
          <span
            className="text-[11px] font-medium tracking-wide uppercase truncate max-w-[140px]"
            style={{ color: notebook.coverAccent }}
          >
            {notebook.subject}
          </span>
          <button
            type="button"
            aria-label="Notebook options"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            className="w-7 h-7 rounded-md flex items-center justify-center text-white/80 hover:text-white hover:bg-black/25 transition-colors -mr-1 -mt-1 shrink-0"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        {/* Cover Label Plate */}
        {notebook.coverStyle === 'classic' || notebook.coverStyle === 'academic' ? (
          <div className="relative z-10 ml-3 mr-1 bg-white/96 rounded-md p-4 shadow-sm border border-black/5">
            <h3 className="font-display font-semibold text-slate-900 text-base leading-snug line-clamp-2">
              {notebook.title}
            </h3>
            {notebook.description ? (
              <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{notebook.description}</p>
            ) : notebook.studentName ? (
              <p className="text-xs text-slate-500 mt-1.5 truncate">{notebook.studentName}</p>
            ) : null}
          </div>
        ) : (
          <div className="relative z-10 pl-3 pr-2 my-auto">
            <h3 className="font-display font-semibold text-white text-xl leading-tight line-clamp-3">
              {notebook.title}
            </h3>
            {notebook.description && (
              <p className="text-xs text-white/75 mt-2 line-clamp-2">{notebook.description}</p>
            )}
          </div>
        )}

        {/* Cover Footer */}
        <div className="relative z-10 pl-3 flex items-center justify-between text-[11px] text-white/75 font-mono-num">
          <span>
            {templateLabel[notebook.template] || notebook.template} · {notebook.paperSize}
          </span>
          <span>
            {notebook.pageCount} {notebook.pageCount === 1 ? 'pg' : 'pgs'}
          </span>
        </div>

        {/* Context Menu Popover */}
        {menuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-12 right-3 z-30 w-44 bg-white dark:bg-[#1E242E] rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 py-1 text-sm text-slate-700 dark:text-slate-200"
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onEdit(notebook);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-500" />
              Edit details & cover
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDuplicate(notebook);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              Duplicate copy
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToggleArchive(notebook);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
            >
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              {notebook.archived ? 'Restore copy' : 'Archive copy'}
            </button>
            <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(notebook);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 text-left"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete copy
            </button>
          </div>
        )}
      </div>

      {/* Clean unboxed metadata underneath */}
      <div className="pt-3 px-0.5 flex items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpen(notebook)}
          className="font-medium text-sm text-slate-900 dark:text-slate-100 hover:text-[#1E3A5F] dark:hover:text-blue-400 truncate text-left"
        >
          {notebook.title}
        </button>
        <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 font-mono-num">
          {formatRelativeTime(notebook.updatedAt || notebook.lastOpenedAt)}
        </span>
      </div>
      <div className="px-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
        {notebook.subject}
        {notebook.archived ? ' · Archived' : ''}
      </div>

      {menuOpen && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
};
