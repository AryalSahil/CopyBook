import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  CloudOff,
  Columns3,
  Copy,
  FileDown,
  FilePlus2,
  FileSearch,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListMinus,
  ListOrdered,
  ListPlus,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Pilcrow,
  Plus,
  Redo2,
  RemoveFormatting,
  Rows3,
  Scissors,
  TextSelect,
  Settings2,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  FONT_FAMILIES,
  Notebook,
  NotebookPage,
  SaveStatus,
} from '../types/notebook';
import {
  createPageDoc,
  deletePageDoc,
  flushPendingOfflineOps,
  listPages,
  queueOfflinePageSave,
  readLocalDraft,
  saveLocalDraft,
  timestampToMs,
  updateNotebookMetadata,
  updatePageDoc,
} from '../lib/notebookService';
import {
  LINE_HEIGHT_PX,
  clientYToLineIndex,
  countOccupiedLines,
  getAlignedLineHeightPx,
  getBlockSpacingLines,
  getPaperLayout,
  snapHeightToGridPx,
} from '../lib/paperLayout';
import { generateSafeId, isSafeUrl, sanitizeHtml } from '../lib/sanitize';
import { ImageInsertModal } from './ImageInsertModal';
import { DocumentAnalyzerDrawer } from './DocumentAnalyzerDrawer';
import { PdfExportModal } from './PdfExportModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { useTheme } from '../hooks/useTheme';
import { authorizePdfExport } from '../lib/adminAuthClient';
import { PaperAppearanceMenu, ThemeToggle } from './ThemeToggle';

interface Props {
  uid: string;
  notebook: Notebook;
  readOnly?: boolean;
  pdfExportEnabled?: boolean;
  imageUploadsEnabled?: boolean;
  onBack: () => void;
  onNotebookUpdated: (updated: Notebook) => void;
  onEditNotebookDetails: (nb: Notebook) => void;
}

const TEXT_COLORS = [
  '#1A2233',
  '#1E3A5F',
  '#1D4ED8',
  '#B91C1C',
  '#15803D',
  '#6D28D9',
  '#B45309',
  '#475569',
];
const HIGHLIGHT_COLORS = ['transparent', '#FEF08A', '#BFDBFE', '#BBF7D0', '#FECACA', '#E9D5FF'];
const FONT_SIZES = [12, 13, 14, 15, 16, 18, 20, 22, 24, 28];

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  ul: boolean;
  ol: boolean;
  block: 'p' | 'h1' | 'h2' | 'h3';
}

const DEFAULT_TOOLBAR_STATE: ToolbarState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  align: 'left',
  ul: false,
  ol: false,
  block: 'p',
};

interface PopoverPos {
  top: number;
  left: number;
}

/** Checks whether a range sits strictly at the beginning of a contentEditable element. */
function isCaretAtStart(el: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  if (!el.contains(range.startContainer)) return false;
  const testRange = document.createRange();
  testRange.selectNodeContents(el);
  testRange.setEnd(range.startContainer, range.startOffset);
  return testRange.toString().replace(/\u200B/g, '').length === 0;
}

/** Checks whether an HTML string has no meaningful visible content. */
function isHtmlVisuallyEmpty(html: string): boolean {
  const stripped = (html || '')
    .replace(/<br\s*\/?>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return !/<img|<table/i.test(html || '') && stripped.trim().length === 0;
}

/** Places caret at the very end (or start) of a contentEditable element. */
function focusAndPlaceCaret(el: HTMLElement, atEnd = true) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(!atEnd);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Computes effective CSS transform scale on an element (1 when unscaled). */
function getEffectiveScale(el: HTMLElement): number {
  const offsetH = el.offsetHeight;
  if (!offsetH) return 1;
  const rectH = el.getBoundingClientRect().height;
  return rectH > 0 ? rectH / offsetH : 1;
}

/** Finds the direct child block inside an editor containing a given node. */
function getDirectBlockChild(editorEl: HTMLElement, node: Node | null): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur.parentNode !== editorEl) {
    cur = cur.parentNode;
  }
  if (!cur || cur === editorEl) return null;
  if (cur.nodeType === Node.ELEMENT_NODE) return cur as HTMLElement;
  return null;
}

/** Checks whether a block element has no visible text, image, or table content. */
function isBlockVisuallyEmpty(el: HTMLElement): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === 'img' || tag === 'table' || tag === 'hr') return false;
  if (el.querySelector('img, table, hr')) return false;
  const txt = (el.textContent || '').replace(/\u00a0/g, ' ').replace(/\u200B/g, '');
  return txt.trim().length === 0;
}

/** Wraps any stray direct text nodes inside the editor in <p> blocks so line indexing stays clean. */
function ensureWrappedBlocks(editorEl: HTMLElement) {
  const nodes = Array.from(editorEl.childNodes);
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent || '';
      if (txt.replace(/\u200B/g, '').length === 0) {
        editorEl.removeChild(node);
      } else {
        const p = document.createElement('p');
        editorEl.insertBefore(p, node);
        p.appendChild(node);
      }
    }
  }
}

/**
 * Ensures images, tables, headings, and multi-line blocks consume an exact
 * integer multiple of LINE_HEIGHT_PX so the following text always starts
 * precisely on the next blue horizontal rule. Uses unscaled CSS heights so
 * zoom levels and mobile viewport fitting stay exact, and preserves user
 * spacing classes (`nb-space-1`, `nb-space-2`).
 */
function snapBlocksToGrid(editorEl: HTMLElement | null) {
  if (!editorEl) return;
  const scale = getEffectiveScale(editorEl);
  const children = Array.from(editorEl.children) as HTMLElement[];
  for (const child of children) {
    const tag = child.tagName.toLowerCase();
    const extraSpacingPx = getBlockSpacingLines(child.className) * LINE_HEIGHT_PX;
    const isMediaOrHeading =
      tag === 'img' ||
      tag === 'table' ||
      tag === 'blockquote' ||
      tag === 'h1' ||
      tag === 'h2' ||
      tag === 'h3';
    const hasNestedMedia =
      (tag === 'p' || tag === 'div') && Boolean(child.querySelector('img, table'));

    if (isMediaOrHeading || hasNestedMedia) {
      child.classList.add('nb-grid-snap');
      child.style.marginBottom = '0px';
      const rawH = child.getBoundingClientRect().height / scale;
      if (rawH > 0) {
        const snappedH = snapHeightToGridPx(rawH);
        const remainder = Math.round((snappedH - rawH) * 100) / 100;
        const totalMb = (remainder > 0.4 ? remainder : 0) + extraSpacingPx;
        child.style.marginBottom = totalMb > 0 ? `${totalMb}px` : '0px';
      } else if (extraSpacingPx > 0) {
        child.style.marginBottom = `${extraSpacingPx}px`;
      }
    } else if (tag === 'p' || tag === 'div') {
      // Only clear inline marginBottom we previously injected; preserve intentional spacing!
      if (child.classList.contains('nb-grid-snap')) {
        child.classList.remove('nb-grid-snap');
        child.style.marginBottom = '';
      }
    }
  }
}

export const NotebookEditor: React.FC<Props> = ({
  uid,
  notebook,
  readOnly = false,
  pdfExportEnabled = true,
  imageUploadsEnabled = true,
  onBack,
  onNotebookUpdated,
  onEditNotebookDetails,
}) => {
  const { resolvedPaperMode } = useTheme();
  const isDarkPaper = resolvedPaperMode === 'dark';
  const [pages, setPages] = useState<NotebookPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [zoom, setZoom] = useState<number>(1);
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [viewportH, setViewportH] = useState<number | null>(null);
  const [showCoverInView, setShowCoverInView] = useState<boolean>(notebook.includeCover);
  const [toolbarState, setToolbarState] = useState<ToolbarState>(DEFAULT_TOOLBAR_STATE);
  const [activeLineNumber, setActiveLineNumber] = useState<number>(1);
  const [activeBlockSpacing, setActiveBlockSpacing] = useState<0 | 1 | 2>(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Anchored popovers rendered outside overflow-x-auto toolbar
  const [openPopover, setOpenPopover] = useState<'color' | 'highlight' | 'table' | null>(null);
  const [popoverPos, setPopoverPos] = useState<PopoverPos>({ top: 0, left: 0 });
  const [hoverTable, setHoverTable] = useState({ r: 3, c: 3 });

  // Contextual active table cell / selected image editing
  const [activeTableCell, setActiveTableCell] = useState<HTMLTableCellElement | null>(null);
  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
  const [selectedImageWidthPct, setSelectedImageWidthPct] = useState<number>(75);
  const [selectedImageAlign, setSelectedImageAlign] = useState<'left' | 'center' | 'right'>('left');

  // Modals / Drawers
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkLabel, setLinkLabel] = useState('');
  const [showImageModal, setShowImageModal] = useState(false);
  const [showDocDrawer, setShowDocDrawer] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [pageToDelete, setPageToDelete] = useState<NotebookPage | null>(null);
  const [deletingPage, setDeletingPage] = useState(false);

  const [fontFamily, setFontFamily] = useState(notebook.fontFamily);
  const [fontSize, setFontSize] = useState(notebook.fontSize);

  const editorRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const cueRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const summaryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const dirtyPagesRef = useRef<Set<string>>(new Set());
  const pagesRef = useRef<NotebookPage[]>([]);
  const paginatingRef = useRef<boolean>(false);
  const savedSelectionRef = useRef<Range | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedImgRef = useRef<HTMLImageElement | null>(null);
  const lastLinePosTsRef = useRef<number>(0);

  const layout = useMemo(
    () => getPaperLayout(notebook.paperSize, notebook.template),
    [notebook.paperSize, notebook.template]
  );

  // CSS custom properties ensuring font size & headings obey exact multiples of 28px
  const editableTypographyVars = useMemo(() => {
    const textLh = getAlignedLineHeightPx(fontSize);
    const h1Lh = fontSize * 1.48 > 24 ? LINE_HEIGHT_PX * 2 : LINE_HEIGHT_PX;
    const h2Lh = fontSize * 1.25 > 24 ? LINE_HEIGHT_PX * 2 : LINE_HEIGHT_PX;
    const h3Lh = fontSize * 1.1 > 24 ? LINE_HEIGHT_PX * 2 : LINE_HEIGHT_PX;
    return {
      '--nb-line-h': `${LINE_HEIGHT_PX}px`,
      '--nb-text-lh': `${textLh}px`,
      '--nb-h1-lh': `${h1Lh}px`,
      '--nb-h2-lh': `${h2Lh}px`,
      '--nb-h3-lh': `${h3Lh}px`,
      lineHeight: `${textLh}px`,
    } as React.CSSProperties;
  }, [fontSize]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2400);
  }, []);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  useEffect(() => {
    selectedImgRef.current = selectedImage;
  }, [selectedImage]);

  useEffect(() => {
    setFontFamily(notebook.fontFamily);
    setFontSize(notebook.fontSize);
    setShowCoverInView(notebook.includeCover);
  }, [notebook.fontFamily, notebook.fontSize, notebook.includeCover]);

  // Fit width automatically on narrow tablet/mobile screens
  useEffect(() => {
    const computeInitialZoom = () => {
      const vw = window.innerWidth;
      if (vw < layout.widthPx + 48) {
        const fitted = Math.max(0.45, Math.min(1, (vw - 32) / layout.widthPx));
        setZoom(Number(fitted.toFixed(2)));
      } else {
        setZoom(1);
      }
    };
    computeInitialZoom();
    window.addEventListener('resize', computeInitialZoom);
    return () => window.removeEventListener('resize', computeInitialZoom);
  }, [layout.widthPx]);

  // Clear image highlight cleanly when deselecting
  const clearSelectedImage = useCallback(() => {
    if (selectedImgRef.current) {
      selectedImgRef.current.classList.remove('nb-img-selected');
    }
    setSelectedImage(null);
  }, []);

  // Re-sync toolbar active states & contextual table detection on selectionchange
  const refreshToolbarState = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const anchorNode = sel.anchorNode;
    if (!anchorNode) return;

    const anchorEl =
      anchorNode.nodeType === Node.ELEMENT_NODE
        ? (anchorNode as HTMLElement)
        : anchorNode.parentElement;

    const insideEditor = Boolean(anchorEl?.closest('.notebook-editable'));
    if (!insideEditor) return;

    // Detect active table cell
    const td = anchorEl?.closest('td, th') as HTMLTableCellElement | null;
    setActiveTableCell(td);

    // Detect active block heading tag
    let block: ToolbarState['block'] = 'p';
    const headingEl = anchorEl?.closest('h1, h2, h3');
    if (headingEl) {
      const t = headingEl.tagName.toLowerCase();
      if (t === 'h1' || t === 'h2' || t === 'h3') block = t;
    }

    let align: ToolbarState['align'] = 'left';
    try {
      if (document.queryCommandState('justifyCenter')) align = 'center';
      else if (document.queryCommandState('justifyRight')) align = 'right';
      else if (document.queryCommandState('justifyFull')) align = 'justify';
    } catch {
      align = 'left';
    }

    let bold = false;
    let italic = false;
    let underline = false;
    let strike = false;
    let ul = false;
    let ol = false;
    try {
      bold = document.queryCommandState('bold');
      italic = document.queryCommandState('italic');
      underline = document.queryCommandState('underline');
      strike = document.queryCommandState('strikeThrough');
      ul = document.queryCommandState('insertUnorderedList');
      ol = document.queryCommandState('insertOrderedList');
    } catch {
      // Ignore queryCommandState errors on unsupported nodes
    }

    const activeEditor = anchorEl?.closest('.notebook-editable') as HTMLElement | null;
    if (activeEditor) {
      const editorRect = activeEditor.getBoundingClientRect();
      const scale = getEffectiveScale(activeEditor);
      const blockEl = getDirectBlockChild(activeEditor, anchorNode);
      const spacingLines = blockEl
        ? getBlockSpacingLines(
            blockEl.className,
            blockEl.classList.contains('nb-grid-snap') ? '' : blockEl.style.marginBottom
          )
        : 0;
      setActiveBlockSpacing(spacingLines >= 2 ? 2 : spacingLines === 1 ? 1 : 0);

      let lineY: number | null = null;
      try {
        const range = sel.getRangeAt(0);
        const rects = range.getClientRects();
        if (rects.length > 0 && rects[0].height > 0) {
          lineY = rects[0].top + rects[0].height * 0.5;
        }
      } catch {
        lineY = null;
      }
      if (lineY === null && blockEl) {
        lineY = blockEl.getBoundingClientRect().top + 10 * scale;
      }
      if (lineY !== null) {
        const idx = clientYToLineIndex(
          lineY,
          editorRect.top,
          activeEditor.offsetHeight || layout.bodyHeightPx,
          editorRect.height,
          layout.lineCount
        );
        setActiveLineNumber(idx + 1);
      }
    }

    setToolbarState({ bold, italic, underline, strike, align, ul, ol, block });
  }, [layout.bodyHeightPx, layout.lineCount]);

  // Keep Enter creating clean <p> lines consistently across Chrome/Safari/Firefox
  useEffect(() => {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      // Ignore unsupported browser command
    }
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', refreshToolbarState);
    return () => document.removeEventListener('selectionchange', refreshToolbarState);
  }, [refreshToolbarState]);

  // Keyboard-aware mobile viewport sizing via visualViewport API
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleResize = () => {
      setViewportH(vv.height);
    };
    handleResize();
    vv.addEventListener('resize', handleResize);
    return () => {
      vv.removeEventListener('resize', handleResize);
    };
  }, []);

  // Online / Offline listener with conflict-safe IndexedDB queue flush
  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      void (async () => {
        const res = await flushPendingOfflineOps(uid);
        if (res.conflicts > 0) {
          showToast(`Synced ${res.synced} · ${res.conflicts} conflict preserved as draft`);
        } else if (res.synced > 0) {
          showToast(`Synced ${res.synced} offline edit${res.synced === 1 ? '' : 's'}`);
        }
        await flushAllDirtyPages();
      })();
    };
    const goOffline = () => {
      setIsOnline(false);
      setSaveStatus('offline');
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Load pages from Firestore & hydrate any newer offline drafts
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    (async () => {
      try {
        let fetched = await listPages(uid, notebook.id);
        if (fetched.length === 0) {
          const todayLabel = new Date().toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
          const first = await createPageDoc(uid, notebook.id, {
            pageNumber: 1,
            contentHtml: '',
            cueHtml: '',
            summaryHtml: '',
            headerDate: todayLabel,
          });
          fetched = [first];
        }

        const hydrated = fetched.map((pg) => {
          const draft = readLocalDraft(uid, notebook.id, pg.id);
          if (draft) {
            dirtyPagesRef.current.add(pg.id);
            return {
              ...pg,
              contentHtml: sanitizeHtml(draft.contentHtml),
              cueHtml: sanitizeHtml(draft.cueHtml),
              summaryHtml: sanitizeHtml(draft.summaryHtml),
              headerDate: draft.headerDate ?? pg.headerDate,
            };
          }
          return pg;
        });

        if (active) {
          setPages(hydrated);
          pagesRef.current = hydrated;
          setLoading(false);
          if (dirtyPagesRef.current.size > 0 && navigator.onLine) {
            setTimeout(() => void flushAllDirtyPages(), 600);
          }
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load notebook pages.');
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, notebook.id]);

  // Flush pending saves when unmounting or before closing tab
  useEffect(() => {
    const onBeforeUnload = () => {
      pagesRef.current.forEach((pg) => {
        if (dirtyPagesRef.current.has(pg.id)) {
          saveLocalDraft(uid, notebook.id, pg.id, {
            contentHtml: pg.contentHtml,
            cueHtml: pg.cueHtml,
            summaryHtml: pg.summaryHtml,
            headerDate: pg.headerDate,
            updatedMs: Date.now(),
          });
        }
      });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      Object.values(saveTimers.current).forEach(clearTimeout);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      void flushAllDirtyPages();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, notebook.id]);

  // Sync DOM innerHTML only when page isn't actively focused (avoids cursor jumps)
  const syncDomFromPage = useCallback((pg: NotebookPage) => {
    const mainEl = editorRefs.current[pg.id];
    if (mainEl && document.activeElement !== mainEl) {
      const safe = sanitizeHtml(pg.contentHtml);
      if (mainEl.innerHTML !== safe) {
        mainEl.innerHTML = safe;
      }
      snapBlocksToGrid(mainEl);
      mainEl.querySelectorAll('img').forEach((img) => {
        if (!img.complete) {
          img.addEventListener('load', () => snapBlocksToGrid(mainEl), { once: true });
        }
      });
    }
    const cueEl = cueRefs.current[pg.id];
    if (cueEl && document.activeElement !== cueEl) {
      const safeCue = sanitizeHtml(pg.cueHtml);
      if (cueEl.innerHTML !== safeCue) cueEl.innerHTML = safeCue;
    }
    const sumEl = summaryRefs.current[pg.id];
    if (sumEl && document.activeElement !== sumEl) {
      const safeSum = sanitizeHtml(pg.summaryHtml);
      if (sumEl.innerHTML !== safeSum) sumEl.innerHTML = safeSum;
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    pages.forEach(syncDomFromPage);
  }, [loading, pages, syncDomFromPage, fontSize, fontFamily]);

  const persistPage = useCallback(
    async (pageId: string) => {
      const pg = pagesRef.current.find((p) => p.id === pageId);
      if (!pg) return;
      if (!navigator.onLine) {
        setSaveStatus('offline');
        saveLocalDraft(uid, notebook.id, pg.id, {
          contentHtml: pg.contentHtml,
          cueHtml: pg.cueHtml,
          summaryHtml: pg.summaryHtml,
          headerDate: pg.headerDate,
          updatedMs: Date.now(),
        });
        await queueOfflinePageSave(uid, notebook.id, pg, timestampToMs(pg.updatedAt));
        return;
      }

      setSaveStatus('saving');
      try {
        await updatePageDoc(uid, notebook.id, pg.id, {
          pageNumber: pg.pageNumber,
          contentHtml: pg.contentHtml,
          cueHtml: pg.cueHtml,
          summaryHtml: pg.summaryHtml,
          headerDate: pg.headerDate,
        });
        dirtyPagesRef.current.delete(pg.id);
        if (dirtyPagesRef.current.size === 0) {
          setSaveStatus('saved');
        }
      } catch {
        await queueOfflinePageSave(uid, notebook.id, pg, timestampToMs(pg.updatedAt));
        setSaveStatus(navigator.onLine ? 'error' : 'offline');
      }
    },
    [uid, notebook.id]
  );

  const flushAllDirtyPages = useCallback(async () => {
    const ids = Array.from(dirtyPagesRef.current);
    for (const id of ids) {
      await persistPage(id);
    }
  }, [persistPage]);

  const scheduleSave = useCallback(
    (pg: NotebookPage) => {
      dirtyPagesRef.current.add(pg.id);
      saveLocalDraft(uid, notebook.id, pg.id, {
        contentHtml: pg.contentHtml,
        cueHtml: pg.cueHtml,
        summaryHtml: pg.summaryHtml,
        headerDate: pg.headerDate,
        updatedMs: Date.now(),
      });
      setSaveStatus(isOnline ? 'saving' : 'offline');

      if (saveTimers.current[pg.id]) {
        clearTimeout(saveTimers.current[pg.id]);
      }
      saveTimers.current[pg.id] = setTimeout(() => {
        void persistPage(pg.id);
      }, 1000);
    },
    [uid, notebook.id, isOnline, persistPage]
  );

  const syncNotebookPageCount = useCallback(
    async (count: number) => {
      if (count === notebook.pageCount) return;
      try {
        await updateNotebookMetadata(uid, notebook.id, { pageCount: count });
        onNotebookUpdated({ ...notebook, pageCount: count });
      } catch {
        // Non-blocking metadata count sync
      }
    },
    [uid, notebook, onNotebookUpdated]
  );

  const addNewPageAt = useCallback(
    async (
      insertAfterIndex: number,
      initialContentHtml = '',
      focusNew = false
    ): Promise<NotebookPage> => {
      const targetNum = insertAfterIndex + 2;
      const newPageId = generateSafeId('pg');
      const todayLabel = new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const optimistic: NotebookPage = {
        id: newPageId,
        ownerId: uid,
        notebookId: notebook.id,
        pageNumber: targetNum,
        contentHtml: sanitizeHtml(initialContentHtml),
        cueHtml: '',
        summaryHtml: '',
        headerDate: todayLabel,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const nextList = [...pagesRef.current];
      nextList.splice(insertAfterIndex + 1, 0, optimistic);
      const renumbered = nextList.map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      pagesRef.current = renumbered;
      setPages(renumbered);

      try {
        await createPageDoc(uid, notebook.id, {
          id: newPageId,
          pageNumber: targetNum,
          contentHtml: initialContentHtml,
          cueHtml: '',
          summaryHtml: '',
          headerDate: todayLabel,
        });
        for (const shifted of renumbered.slice(insertAfterIndex + 2)) {
          void updatePageDoc(uid, notebook.id, shifted.id, { pageNumber: shifted.pageNumber });
        }
        void syncNotebookPageCount(renumbered.length);
      } catch {
        saveLocalDraft(uid, notebook.id, newPageId, {
          contentHtml: initialContentHtml,
          cueHtml: '',
          summaryHtml: '',
          headerDate: todayLabel,
          updatedMs: Date.now(),
        });
        setSaveStatus(navigator.onLine ? 'error' : 'offline');
      }

      if (focusNew) {
        setActivePageIndex(insertAfterIndex + 1);
        setTimeout(() => {
          const el = editorRefs.current[newPageId];
          if (el) {
            focusAndPlaceCaret(el, false);
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 60);
      }

      return optimistic;
    },
    [uid, notebook.id, syncNotebookPageCount]
  );

  // Split a single overflowing block cleanly while preserving inline formatting
  const splitOversizedBlock = (block: Node, editorEl: HTMLElement): Node | null => {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let n = walker.nextNode();
    while (n) {
      if ((n.textContent || '').trim().length > 0) textNodes.push(n as Text);
      n = walker.nextNode();
    }
    if (textNodes.length === 0) return null;

    // Binary search word boundary on the last fitting text position
    let fullLen = 0;
    for (const tn of textNodes) fullLen += tn.textContent?.length || 0;
    if (fullLen < 8) return null;

    const extractFrom = (tn: Text, offset: number): DocumentFragment => {
      const r = document.createRange();
      r.setStart(tn, offset);
      r.setEndAfter(block.lastChild || tn);
      return r.extractContents();
    };

    // Approximate split point at ~62% of text length, snapped to nearest whitespace
    const targetPos = Math.max(1, Math.floor(fullLen * 0.62));
    let acc = 0;
    for (const tn of textNodes) {
      const val = tn.textContent || '';
      if (acc + val.length >= targetPos) {
        let localOffset = Math.max(1, targetPos - acc);
        const spaceBack = val.lastIndexOf(' ', localOffset);
        if (spaceBack > 0) localOffset = spaceBack;
        const frag = extractFrom(tn, localOffset);
        if (frag.textContent?.trim()) {
          const wrapper = document.createElement(
            block.nodeType === Node.ELEMENT_NODE &&
              ['p', 'div', 'h1', 'h2', 'h3', 'blockquote'].includes(
                (block as HTMLElement).tagName.toLowerCase()
              )
              ? (block as HTMLElement).tagName.toLowerCase()
              : 'p'
          );
          wrapper.appendChild(frag);
          // Trim leading whitespace on wrapped block
          const firstTxt = wrapper.firstChild;
          if (firstTxt && firstTxt.nodeType === Node.TEXT_NODE && firstTxt.textContent) {
            firstTxt.textContent = firstTxt.textContent.replace(/^\s+/, '');
          }
          // Make sure editor height re-evaluated cleanly
          void editorEl.scrollHeight;
          return wrapper;
        }
      }
      acc += val.length;
    }
    return null;
  };

  // Automatic real DOM pagination engine: pushes overflowing nodes cleanly to next page
  const paginateOverflowFrom = useCallback(
    async (pageIndex: number) => {
      if (paginatingRef.current) return;
      paginatingRef.current = true;
      try {
        let idx = pageIndex;
        let safety = 0;

        while (idx < pagesRef.current.length && safety < 25) {
          safety++;
          const current = pagesRef.current[idx];
          const el = editorRefs.current[current.id];
          if (!el) break;

          snapBlocksToGrid(el);

          if (el.scrollHeight <= el.clientHeight + 2) break;

          const overflowNodes: Node[] = [];
          let movedCursorToNext = false;
          const sel = window.getSelection();
          const activeNode = sel?.anchorNode;

          while (el.scrollHeight > el.clientHeight + 2 && el.lastChild) {
            const last = el.lastChild;
            if (el.childNodes.length === 1) {
              const splitPart = splitOversizedBlock(last, el);
              if (!splitPart) break;
              movedCursorToNext = true;
              overflowNodes.unshift(splitPart);
              break;
            }

            if (activeNode && last.contains(activeNode)) {
              movedCursorToNext = true;
            }
            overflowNodes.unshift(last);
            el.removeChild(last);
          }

          if (overflowNodes.length === 0) break;

          const temp = document.createElement('div');
          overflowNodes.forEach((n) => temp.appendChild(n));
          const overflowHtml = sanitizeHtml(temp.innerHTML);

          // Avoid spawning a new blank page for an empty trailing break
          if (isHtmlVisuallyEmpty(overflowHtml) && !pagesRef.current[idx + 1]) {
            const keptHtml = sanitizeHtml(el.innerHTML);
            const updatedCurrent: NotebookPage = { ...current, contentHtml: keptHtml };
            pagesRef.current = pagesRef.current.map((p) => (p.id === current.id ? updatedCurrent : p));
            scheduleSave(updatedCurrent);
            break;
          }

          const keptHtml = sanitizeHtml(el.innerHTML);
          const updatedCurrent: NotebookPage = { ...current, contentHtml: keptHtml };
          pagesRef.current = pagesRef.current.map((p) => (p.id === current.id ? updatedCurrent : p));
          setPages([...pagesRef.current]);
          scheduleSave(updatedCurrent);

          let nextPage = pagesRef.current[idx + 1];
          if (!nextPage) {
            nextPage = await addNewPageAt(idx, overflowHtml, movedCursorToNext);
            await new Promise((r) => setTimeout(r, 40));
          } else {
            const mergedHtml = sanitizeHtml(overflowHtml + (nextPage.contentHtml || ''));
            const updatedNext: NotebookPage = { ...nextPage, contentHtml: mergedHtml };
            pagesRef.current = pagesRef.current.map((p) => (p.id === nextPage!.id ? updatedNext : p));
            setPages([...pagesRef.current]);
            const nextEl = editorRefs.current[nextPage.id];
            if (nextEl) {
              nextEl.innerHTML = mergedHtml;
              snapBlocksToGrid(nextEl);
              if (movedCursorToNext) {
                setActivePageIndex(idx + 1);
                focusAndPlaceCaret(nextEl, false);
                nextEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }
            scheduleSave(updatedNext);
            await new Promise((r) => setTimeout(r, 20));
          }

          idx++;
        }
      } finally {
        paginatingRef.current = false;
      }
    },
    [addNewPageAt, scheduleSave]
  );

  const handleFieldInput = useCallback(
    (pageId: string, pageIndex: number, field: 'contentHtml' | 'cueHtml' | 'summaryHtml') => {
      const el =
        field === 'contentHtml'
          ? editorRefs.current[pageId]
          : field === 'cueHtml'
          ? cueRefs.current[pageId]
          : summaryRefs.current[pageId];
      if (!el) return;

      if (field === 'contentHtml') {
        snapBlocksToGrid(el);
      }

      const rawHtml = el.innerHTML;
      const current = pagesRef.current.find((p) => p.id === pageId);
      if (!current) return;

      const updated: NotebookPage = { ...current, [field]: rawHtml };
      pagesRef.current = pagesRef.current.map((p) => (p.id === pageId ? updated : p));
      scheduleSave(updated);

      if (field === 'contentHtml' && el.scrollHeight > el.clientHeight + 2) {
        void paginateOverflowFrom(pageIndex);
      }
    },
    [paginateOverflowFrom, scheduleSave]
  );

  const handlePaste = (e: React.ClipboardEvent, pageIndex: number, pageId: string) => {
    const htmlData = e.clipboardData.getData('text/html');
    const plainData = e.clipboardData.getData('text/plain');
    if (!htmlData && !plainData) return;

    e.preventDefault();
    const safeInsert = htmlData
      ? sanitizeHtml(htmlData)
      : plainData
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .split(/\r?\n/)
          .map((line) => (line.trim() ? `<p>${line}</p>` : '<p><br></p>'))
          .join('');

    document.execCommand('insertHTML', false, safeInsert);
    setTimeout(() => {
      const el = editorRefs.current[pageId];
      if (el) {
        el.querySelectorAll('img').forEach((img) => {
          if (!img.complete) {
            img.addEventListener('load', () => {
              snapBlocksToGrid(el);
              handleFieldInput(pageId, pageIndex, 'contentHtml');
            }, { once: true });
          }
        });
      }
      handleFieldInput(pageId, pageIndex, 'contentHtml');
      void paginateOverflowFrom(pageIndex);
    }, 15);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = (): HTMLDivElement | null => {
    const activePg = pagesRef.current[activePageIndex];
    if (!activePg) return null;
    const el = editorRefs.current[activePg.id];
    if (el && document.activeElement !== el) el.focus();
    const sel = window.getSelection();
    if (
      savedSelectionRef.current &&
      sel &&
      el &&
      el.contains(savedSelectionRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
    }
    return el;
  };

  const execFormat = (command: string, value?: string) => {
    const el = restoreSelection();
    if (!el) return;

    if (command === 'hiliteColor') {
      const ok = document.execCommand('hiliteColor', false, value);
      if (!ok) {
        document.execCommand('backColor', false, value);
      }
    } else {
      document.execCommand(command, false, value);
    }

    const activePg = pagesRef.current[activePageIndex];
    if (activePg) {
      handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    }
    saveSelection();
    refreshToolbarState();
  };

  const handleSelectAllPage = () => {
    const activePg = pagesRef.current[activePageIndex];
    if (!activePg) return;
    const el = editorRefs.current[activePg.id];
    if (!el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    saveSelection();
    refreshToolbarState();
  };

  const handleClipboardAction = async (action: 'cut' | 'copy' | 'paste') => {
    const el = restoreSelection();
    if (!el) return;
    if (action === 'copy') {
      const ok = document.execCommand('copy');
      if (!ok && navigator.clipboard) {
        const txt = window.getSelection()?.toString() || '';
        if (txt) await navigator.clipboard.writeText(txt).catch(() => {});
      }
      showToast('Copied selection');
      return;
    }
    if (action === 'cut') {
      document.execCommand('cut');
      const activePg = pagesRef.current[activePageIndex];
      if (activePg) handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
      return;
    }
    if (action === 'paste') {
      if (navigator.clipboard?.readText) {
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            const safe = text
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .split(/\r?\n/)
              .map((line) => (line.trim() ? `<p>${line}</p>` : '<p><br></p>'))
              .join('');
            document.execCommand('insertHTML', false, safe);
            const activePg = pagesRef.current[activePageIndex];
            if (activePg) handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
          }
          return;
        } catch {
          showToast('Use Ctrl/Cmd+V to paste directly');
          return;
        }
      }
      showToast('Use Ctrl/Cmd+V to paste directly');
    }
  };

  const applyInlineStyleToSelection = (stylePatch: Record<string, string>) => {
    const el = restoreSelection();
    if (!el) return false;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.commonAncestorContainer)) return false;

    const span = document.createElement('span');
    Object.entries(stylePatch).forEach(([k, v]) => {
      span.style.setProperty(k, v);
    });

    try {
      const contents = range.extractContents();
      span.appendChild(contents);
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedSelectionRef.current = nextRange.cloneRange();
    } catch {
      return false;
    }

    const activePg = pagesRef.current[activePageIndex];
    if (activePg) {
      handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    }
    refreshToolbarState();
    return true;
  };

  const handleChangeFontFamily = (nextFont: string) => {
    const appliedInline = applyInlineStyleToSelection({ 'font-family': nextFont });
    if (appliedInline) {
      showToast('Applied font to selection');
      return;
    }
    setFontFamily(nextFont);
    void updateNotebookMetadata(uid, notebook.id, { fontFamily: nextFont });
    onNotebookUpdated({ ...notebook, fontFamily: nextFont });
  };

  const handleChangeFontSize = (nextSize: number) => {
    if (readOnly) return;
    const lineH = getAlignedLineHeightPx(nextSize);
    const activePg = pagesRef.current[activePageIndex];
    const editorEl = activePg ? editorRefs.current[activePg.id] : null;
    const sel = window.getSelection();
    const anchorEl = sel?.anchorNode
      ? sel.anchorNode.nodeType === Node.ELEMENT_NODE
        ? (sel.anchorNode as HTMLElement)
        : sel.anchorNode.parentElement
      : null;
    const activeHeading = anchorEl?.closest('h1, h2, h3') as HTMLElement | null;

    const appliedInline = applyInlineStyleToSelection({
      'font-size': `${nextSize}px`,
      'line-height': `${lineH}px`,
    });
    if (appliedInline) {
      if (activeHeading && editorEl && editorEl.contains(activeHeading)) {
        activeHeading.style.lineHeight = `${lineH}px`;
        snapBlocksToGrid(editorEl);
        if (activePg) handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
      }
      showToast(`Set selection to ${nextSize}px`);
      return;
    }

    // If caret sits inside a heading with no selection, resize that entire heading block
    if (activeHeading && editorEl && editorEl.contains(activeHeading) && activePg) {
      activeHeading.style.fontSize = `${nextSize}px`;
      activeHeading.style.lineHeight = `${lineH}px`;
      snapBlocksToGrid(editorEl);
      handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
      showToast(`Set heading to ${nextSize}px`);
      return;
    }

    setFontSize(nextSize);
    void updateNotebookMetadata(uid, notebook.id, { fontSize: nextSize });
    onNotebookUpdated({ ...notebook, fontSize: nextSize });
  };

  const insertHtmlIntoActivePage = (html: string) => {
    const activePg = pagesRef.current[activePageIndex];
    if (!activePg) return;
    const el = editorRefs.current[activePg.id];
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (savedSelectionRef.current && el.contains(savedSelectionRef.current.commonAncestorContainer)) {
      sel?.removeAllRanges();
      sel?.addRange(savedSelectionRef.current);
    } else {
      focusAndPlaceCaret(el, true);
    }
    const clean = sanitizeHtml(html);
    document.execCommand('insertHTML', false, clean);
    setTimeout(() => {
      el.querySelectorAll('img').forEach((img) => {
        if (!img.complete) {
          img.addEventListener('load', () => {
            snapBlocksToGrid(el);
            handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
          }, { once: true });
        }
      });
      handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
      void paginateOverflowFrom(activePageIndex);
    }, 25);
  };

  const handleInsertTable = (rows: number, cols: number) => {
    let html = '<table><thead><tr>';
    for (let c = 0; c < cols; c++) html += `<th>Header ${c + 1}</th>`;
    html += '</tr></thead><tbody>';
    for (let r = 1; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) html += '<td>&nbsp;</td>';
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    insertHtmlIntoActivePage(html);
    setOpenPopover(null);
  };

  // Structural table editing commands
  const mutateActiveTable = (
    op: 'addRowAbove' | 'addRowBelow' | 'delRow' | 'addColLeft' | 'addColRight' | 'delCol' | 'delTable'
  ) => {
    const cell = activeTableCell;
    if (!cell) return;
    const row = cell.closest('tr') as HTMLTableRowElement | null;
    const table = cell.closest('table') as HTMLTableElement | null;
    const activePg = pagesRef.current[activePageIndex];
    if (!row || !table || !activePg) return;

    const colIdx = cell.cellIndex;
    const colCount = Math.max(...Array.from(table.rows).map((r) => r.cells.length), 1);

    if (op === 'delTable') {
      table.remove();
      setActiveTableCell(null);
    } else if (op === 'addRowAbove' || op === 'addRowBelow') {
      const targetBody = row.parentElement?.tagName.toLowerCase() === 'thead' && op === 'addRowBelow'
        ? table.tBodies[0] || table.createTBody()
        : row.parentElement || table;
      const newRow = document.createElement('tr');
      for (let c = 0; c < colCount; c++) {
        const td = document.createElement(op === 'addRowAbove' && row.parentElement?.tagName.toLowerCase() === 'thead' ? 'th' : 'td');
        td.innerHTML = '&nbsp;';
        newRow.appendChild(td);
      }
      if (op === 'addRowAbove') {
        targetBody.insertBefore(newRow, row);
      } else if (row.parentElement === targetBody) {
        targetBody.insertBefore(newRow, row.nextSibling);
      } else {
        targetBody.insertBefore(newRow, targetBody.firstChild);
      }
    } else if (op === 'delRow') {
      if (table.rows.length <= 1) {
        table.remove();
        setActiveTableCell(null);
      } else {
        row.remove();
      }
    } else if (op === 'addColLeft' || op === 'addColRight') {
      Array.from(table.rows).forEach((r) => {
        const isHeader = r.parentElement?.tagName.toLowerCase() === 'thead';
        const newCell = document.createElement(isHeader ? 'th' : 'td');
        newCell.innerHTML = isHeader ? 'Header' : '&nbsp;';
        const refCell = op === 'addColLeft' ? r.cells[colIdx] : r.cells[colIdx + 1];
        r.insertBefore(newCell, refCell || null);
      });
    } else if (op === 'delCol') {
      if (colCount <= 1) {
        table.remove();
        setActiveTableCell(null);
      } else {
        Array.from(table.rows).forEach((r) => {
          if (r.cells[colIdx]) r.deleteCell(colIdx);
        });
      }
    }

    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
  };

  /**
   * Computes which horizontal ruled line was clicked/tapped (zoom- and touch-safe).
   * If that line sits below existing content, inserts just enough blank `<p><br></p>`
   * lines to reach it and drops the caret directly onto that line without shifting
   * earlier paragraphs.
   */
  const positionCaretAtRuledLine = useCallback(
    (pageId: string, pageIndex: number, clientY: number, forceIfInside = false) => {
      if (readOnly) return false;
      const now = Date.now();
      if (now - lastLinePosTsRef.current < 80) return false;
      const el = editorRefs.current[pageId];
      if (!el) return false;

      const elRect = el.getBoundingClientRect();
      const scale = getEffectiveScale(el);
      const targetLineIdx = clientYToLineIndex(
        clientY,
        elRect.top,
        el.offsetHeight || layout.bodyHeightPx,
        elRect.height,
        layout.lineCount
      );

      // Measure bottom edge (in unscaled CSS px) of all existing blocks including margins
      let occupiedPx = 0;
      const children = Array.from(el.children) as HTMLElement[];
      if (children.length > 0) {
        const last = children[children.length - 1];
        const lastRect = last.getBoundingClientRect();
        const mb = parseFloat(window.getComputedStyle(last).marginBottom || '0') || 0;
        occupiedPx = (lastRect.bottom - elRect.top) / scale + mb;
      } else if (el.textContent && el.textContent.trim().length > 0) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        occupiedPx = (r.bottom - elRect.top) / scale;
      }

      const occupiedLines = countOccupiedLines(occupiedPx);
      if (targetLineIdx < occupiedLines && !forceIfInside) {
        return false;
      }

      lastLinePosTsRef.current = now;
      setActivePageIndex(pageIndex);

      if (targetLineIdx >= occupiedLines) {
        ensureWrappedBlocks(el);
        const linesToAdd = Math.min(
          layout.lineCount - occupiedLines,
          targetLineIdx - occupiedLines + 1
        );
        let lastCreated: HTMLElement | null = null;
        for (let i = 0; i < linesToAdd; i++) {
          const p = document.createElement('p');
          p.innerHTML = '<br>';
          el.appendChild(p);
          lastCreated = p;
        }
        const focusTarget = lastCreated || (el.lastElementChild as HTMLElement | null);
        if (focusTarget) {
          el.focus();
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.setStart(focusTarget, 0);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
          }
          setActiveLineNumber(targetLineIdx + 1);
          handleFieldInput(pageId, pageIndex, 'contentHtml');
          saveSelection();
          refreshToolbarState();
          return true;
        }
      }

      // Clicking left/right margin beside existing lines places caret at that line
      if (forceIfInside && children.length > 0) {
        let matchBlock: HTMLElement = children[children.length - 1];
        for (const ch of children) {
          const r = ch.getBoundingClientRect();
          const mb = parseFloat(window.getComputedStyle(ch).marginBottom || '0') || 0;
          const bottomScaled = r.bottom + mb * scale;
          if (clientY <= bottomScaled) {
            matchBlock = ch;
            break;
          }
        }
        el.focus();
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(matchBlock);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        setActiveLineNumber(targetLineIdx + 1);
        saveSelection();
        refreshToolbarState();
        return true;
      }

      return false;
    },
    [handleFieldInput, layout.bodyHeightPx, layout.lineCount, readOnly, refreshToolbarState]
  );

  // Get active editor & direct block child (creating one if editor is empty)
  const getActiveBlockContext = () => {
    const activePg = pagesRef.current[activePageIndex];
    if (!activePg) return null;
    const el = editorRefs.current[activePg.id];
    if (!el) return null;

    if (selectedImgRef.current && el.contains(selectedImgRef.current)) {
      const imgBlock = getDirectBlockChild(el, selectedImgRef.current) || selectedImgRef.current;
      return { activePg, el, block: imgBlock };
    }

    restoreSelection();
    ensureWrappedBlocks(el);
    const sel = window.getSelection();
    let block = sel?.anchorNode ? getDirectBlockChild(el, sel.anchorNode) : null;
    if (!block) {
      if (el.lastElementChild) {
        block = el.lastElementChild as HTMLElement;
      } else {
        const p = document.createElement('p');
        p.innerHTML = '<br>';
        el.appendChild(p);
        block = p;
      }
    }
    return { activePg, el, block };
  };

  const placeCaretInBlock = (el: HTMLElement, block: HTMLElement, atEnd = false) => {
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    if (isBlockVisuallyEmpty(block)) {
      range.setStart(block, 0);
      range.collapse(true);
    } else {
      range.selectNodeContents(block);
      range.collapse(!atEnd);
    }
    sel.removeAllRanges();
    sel.addRange(range);
    saveSelection();
    refreshToolbarState();
  };

  const handleInsertBlankLine = () => {
    if (readOnly) return;
    const ctx = getActiveBlockContext();
    if (!ctx) return;
    const { activePg, el, block } = ctx;
    const blank = document.createElement('p');
    blank.innerHTML = '<br>';
    el.insertBefore(blank, block.nextSibling);
    snapBlocksToGrid(el);
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    refreshToolbarState();
    showToast('Inserted blank line');
  };

  const handleRemoveBlankLine = () => {
    if (readOnly) return;
    const ctx = getActiveBlockContext();
    if (!ctx) return;
    const { activePg, el, block } = ctx;

    let targetToRemove: HTMLElement | null = null;
    let nextFocus: HTMLElement | null = null;
    if (isBlockVisuallyEmpty(block)) {
      if (el.children.length <= 1) {
        showToast('Keeping the last line on the page');
        return;
      }
      targetToRemove = block;
      nextFocus = (block.previousElementSibling || block.nextElementSibling) as HTMLElement | null;
    } else if (
      block.nextElementSibling &&
      isBlockVisuallyEmpty(block.nextElementSibling as HTMLElement)
    ) {
      targetToRemove = block.nextElementSibling as HTMLElement;
      nextFocus = block;
    } else if (
      block.previousElementSibling &&
      isBlockVisuallyEmpty(block.previousElementSibling as HTMLElement)
    ) {
      targetToRemove = block.previousElementSibling as HTMLElement;
      nextFocus = block;
    }

    if (!targetToRemove) {
      showToast('No blank line adjacent to cursor');
      return;
    }

    targetToRemove.remove();
    if (nextFocus) placeCaretInBlock(el, nextFocus, true);
    snapBlocksToGrid(el);
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    refreshToolbarState();
    showToast('Removed blank line');
  };

  const handleSetParagraphSpacing = (lines: 0 | 1 | 2) => {
    if (readOnly) return;
    const ctx = getActiveBlockContext();
    if (!ctx) return;
    const { activePg, el, block } = ctx;
    const nextVal: 0 | 1 | 2 = activeBlockSpacing === lines && lines !== 0 ? 0 : lines;
    block.classList.remove('nb-space-1', 'nb-space-2');
    if (nextVal === 1) block.classList.add('nb-space-1');
    if (nextVal === 2) block.classList.add('nb-space-2');
    setActiveBlockSpacing(nextVal);
    snapBlocksToGrid(el);
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    refreshToolbarState();
    showToast(nextVal === 0 ? 'Standard single spacing' : `Added ${nextVal}-line spacing below`);
  };

  const handleInsertParagraphBelow = () => {
    if (readOnly) return;
    const ctx = getActiveBlockContext();
    if (!ctx) return;
    const { activePg, el, block } = ctx;
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    el.insertBefore(p, block.nextSibling);
    placeCaretInBlock(el, p, false);
    snapBlocksToGrid(el);
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    refreshToolbarState();
  };

  const handleMoveActiveBlock = (dir: 'up' | 'down') => {
    if (readOnly) return;
    const ctx = getActiveBlockContext();
    if (!ctx) return;
    const { activePg, el, block } = ctx;
    if (dir === 'up') {
      const prev = block.previousElementSibling;
      if (!prev) {
        showToast('Already at the top line');
        return;
      }
      el.insertBefore(block, prev);
    } else {
      const next = block.nextElementSibling;
      if (!next) {
        showToast('Already at the bottom line');
        return;
      }
      el.insertBefore(next, block);
    }
    snapBlocksToGrid(el);
    if (!selectedImgRef.current || !block.contains(selectedImgRef.current)) {
      placeCaretInBlock(el, block, true);
    }
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    refreshToolbarState();
    showToast(dir === 'up' ? 'Moved up' : 'Moved down');
  };

  // Image click selection + empty ruled-line click-to-position
  const handleEditorClick = (
    e: React.MouseEvent<HTMLDivElement>,
    pageId?: string,
    pageIndex?: number
  ) => {
    const target = e.target as HTMLElement;
    if (target.tagName.toLowerCase() === 'img') {
      const img = target as HTMLImageElement;
      if (selectedImgRef.current && selectedImgRef.current !== img) {
        selectedImgRef.current.classList.remove('nb-img-selected');
      }
      img.classList.add('nb-img-selected');
      setSelectedImage(img);
      const widthStr = img.style.width || '';
      const pctMatch = widthStr.match(/(\d+(?:\.\d+)?)%/);
      if (pctMatch) {
        setSelectedImageWidthPct(Math.round(Number(pctMatch[1])));
      } else if (img.parentElement) {
        const pW = img.parentElement.clientWidth || 600;
        const pct = Math.min(100, Math.max(15, Math.round((img.getBoundingClientRect().width / pW) * 100)));
        setSelectedImageWidthPct(pct);
      }
      const ml = img.style.marginLeft;
      const mr = img.style.marginRight;
      if (ml === 'auto' && mr === 'auto') setSelectedImageAlign('center');
      else if (ml === 'auto') setSelectedImageAlign('right');
      else setSelectedImageAlign('left');
      return;
    }

    if (selectedImgRef.current) {
      clearSelectedImage();
    }

    // Clicking empty space on any ruled line below existing content positions the caret right there
    if (pageId !== undefined && pageIndex !== undefined && target === e.currentTarget) {
      if (positionCaretAtRuledLine(pageId, pageIndex, e.clientY, false)) {
        return;
      }
    }

    refreshToolbarState();
  };

  const updateSelectedImageStyle = (patch: { widthPct?: number; align?: 'left' | 'center' | 'right' }) => {
    const img = selectedImgRef.current;
    const activePg = pagesRef.current[activePageIndex];
    if (!img || !activePg) return;

    if (patch.widthPct !== undefined) {
      const clamped = Math.max(15, Math.min(100, patch.widthPct));
      img.style.width = `${clamped}%`;
      img.style.height = 'auto';
      setSelectedImageWidthPct(clamped);
    }
    if (patch.align) {
      img.style.display = 'block';
      if (patch.align === 'left') {
        img.style.marginLeft = '0';
        img.style.marginRight = 'auto';
      } else if (patch.align === 'center') {
        img.style.marginLeft = 'auto';
        img.style.marginRight = 'auto';
      } else {
        img.style.marginLeft = 'auto';
        img.style.marginRight = '0';
      }
      setSelectedImageAlign(patch.align);
    }
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
  };

  const moveSelectedImage = (dir: 'up' | 'down') => {
    if (readOnly) return;
    const img = selectedImgRef.current;
    const activePg = pagesRef.current[activePageIndex];
    if (!img || !activePg) return;
    const el = editorRefs.current[activePg.id];
    if (!el || !el.contains(img)) return;

    const block = getDirectBlockChild(el, img) || img;
    if (dir === 'up') {
      const prev = block.previousElementSibling;
      if (!prev) {
        showToast('Image is already at the top');
        return;
      }
      el.insertBefore(block, prev);
    } else {
      const next = block.nextElementSibling;
      if (!next) {
        showToast('Image is already at the bottom');
        return;
      }
      el.insertBefore(next, block);
    }
    snapBlocksToGrid(el);
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
    showToast(dir === 'up' ? 'Moved image up' : 'Moved image down');
  };

  const deleteSelectedImage = () => {
    const img = selectedImgRef.current;
    const activePg = pagesRef.current[activePageIndex];
    if (!img || !activePg) return;
    img.remove();
    setSelectedImage(null);
    handleFieldInput(activePg.id, activePageIndex, 'contentHtml');
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeUrl(linkUrl)) return;
    const label = (linkLabel.trim() || linkUrl.trim())
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    insertHtmlIntoActivePage(
      `<a href="${linkUrl.trim()}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );
    setShowLinkModal(false);
    setLinkUrl('https://');
    setLinkLabel('');
  };

  // Keyboard shortcuts + cross-page Backspace + table Tab navigation
  const handleEditorKeyDown = async (
    e: React.KeyboardEvent<HTMLDivElement>,
    idx: number,
    pg: NotebookPage
  ) => {
    const mod = e.metaKey || e.ctrlKey;

    if (mod && e.key === 'Enter') {
      e.preventDefault();
      await addNewPageAt(idx, '', true);
      return;
    }

    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      handleSelectAllPage();
      return;
    }

    if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      execFormat('bold');
      return;
    }

    if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      execFormat('italic');
      return;
    }

    if (mod && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      execFormat('underline');
      return;
    }

    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      execFormat('redo');
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      execFormat('redo');
      return;
    }

    if (e.key === 'Tab') {
      const sel = window.getSelection();
      const anchor = sel?.anchorNode;
      const anchorEl = anchor?.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor?.parentElement;
      const cell = anchorEl?.closest('td, th') as HTMLTableCellElement | null;
      if (cell) {
        e.preventDefault();
        const table = cell.closest('table');
        if (!table) return;
        const cells = Array.from(table.querySelectorAll('th, td')) as HTMLElement[];
        const curPos = cells.indexOf(cell);
        const nextPos = e.shiftKey ? curPos - 1 : curPos + 1;
        if (nextPos >= 0 && nextPos < cells.length) {
          focusAndPlaceCaret(cells[nextPos], true);
        } else if (!e.shiftKey) {
          // Append new row when tabbing past last cell
          const row = cell.closest('tr');
          const tbody = table.tBodies[0] || table.createTBody();
          const newRow = document.createElement('tr');
          const colCount = row ? row.cells.length : 1;
          for (let c = 0; c < colCount; c++) {
            const td = document.createElement('td');
            td.innerHTML = '&nbsp;';
            newRow.appendChild(td);
          }
          tbody.appendChild(newRow);
          const firstCell = newRow.cells[0];
          if (firstCell) focusAndPlaceCaret(firstCell, false);
          handleFieldInput(pg.id, idx, 'contentHtml');
        }
        return;
      }

      e.preventDefault();
      execFormat(e.shiftKey ? 'outdent' : 'indent');
      return;
    }

    // Backspace at start of page N+1 smoothly moves back to page N (and cleans up empty trailing page)
    if (e.key === 'Backspace' && idx > 0) {
      const el = editorRefs.current[pg.id];
      if (el && isCaretAtStart(el)) {
        const prevPg = pagesRef.current[idx - 1];
        const prevEl = prevPg ? editorRefs.current[prevPg.id] : null;
        if (prevPg && prevEl) {
          e.preventDefault();
          if (isHtmlVisuallyEmpty(el.innerHTML) && pagesRef.current.length > 1) {
            await deletePageDoc(uid, notebook.id, pg.id).catch(() => {});
            const remaining = pagesRef.current
              .filter((p) => p.id !== pg.id)
              .map((p, i) => ({ ...p, pageNumber: i + 1 }));
            pagesRef.current = remaining;
            setPages(remaining);
            for (const p of remaining) {
              void updatePageDoc(uid, notebook.id, p.id, { pageNumber: p.pageNumber });
            }
            void syncNotebookPageCount(remaining.length);
          }
          setActivePageIndex(idx - 1);
          focusAndPlaceCaret(prevEl, true);
          prevEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  };

  const handleConfirmDeletePage = async () => {
    if (!pageToDelete || pages.length <= 1) {
      setPageToDelete(null);
      return;
    }
    setDeletingPage(true);
    try {
      await deletePageDoc(uid, notebook.id, pageToDelete.id);
      const remaining = pagesRef.current
        .filter((p) => p.id !== pageToDelete.id)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      pagesRef.current = remaining;
      setPages(remaining);
      setActivePageIndex((i) => Math.max(0, Math.min(i, remaining.length - 1)));
      for (const p of remaining) {
        void updatePageDoc(uid, notebook.id, p.id, { pageNumber: p.pageNumber });
      }
      void syncNotebookPageCount(remaining.length);
    } finally {
      setDeletingPage(false);
      setPageToDelete(null);
    }
  };

  const jumpToPage = (idx: number) => {
    const clamped = Math.max(0, Math.min(pages.length - 1, idx));
    setActivePageIndex(clamped);
    const pg = pages[clamped];
    if (pg) {
      const node = document.getElementById(`copybook-sheet-${pg.id}`);
      node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleDateChange = (pageId: string, val: string) => {
    const current = pagesRef.current.find((p) => p.id === pageId);
    if (!current) return;
    const updated = { ...current, headerDate: val };
    pagesRef.current = pagesRef.current.map((p) => (p.id === pageId ? updated : p));
    setPages([...pagesRef.current]);
    scheduleSave(updated);
  };

  const togglePopover = (kind: 'color' | 'highlight' | 'table', btnEl: HTMLElement) => {
    if (openPopover === kind) {
      setOpenPopover(null);
      return;
    }
    saveSelection();
    const rect = btnEl.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - 180);
    setPopoverPos({ top: rect.bottom + 6, left });
    setOpenPopover(kind);
  };

  const paperBgClass =
    notebook.template === 'ruled'
      ? 'paper-ruled-bg'
      : notebook.template === 'grid'
      ? 'paper-grid-bg'
      : notebook.template === 'dotted'
      ? 'paper-dotted-bg'
      : '';

  return (
    <div
      style={viewportH ? { height: `${viewportH}px` } : undefined}
      className="h-[100dvh] flex flex-col bg-[#E9ECF1] dark:bg-[#0A0E13] overflow-hidden"
    >
      {/* Top Editor Header (hidden in Focus Mode on mobile/desktop for distraction-free writing) */}
      {!focusMode && (
      <header className="h-14 shrink-0 bg-white dark:bg-[#11161D] border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={async () => {
              await flushAllDirtyPages();
              onBack();
            }}
            aria-label="Back to dashboard"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div
            className="w-3 h-7 rounded-sm shrink-0"
            style={{ backgroundColor: notebook.coverColor }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {notebook.title}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5">
              <span>{notebook.subject}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{notebook.template}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{notebook.paperSize}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline font-mono-num">{layout.lineCount} lines/page</span>
            </div>
          </div>
        </div>

        {/* Save Status + Primary Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mr-2 whitespace-nowrap">
            {saveStatus === 'saving' && (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                <span>Saving...</span>
              </>
            )}
            {saveStatus === 'saved' && (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Saved</span>
              </>
            )}
            {saveStatus === 'offline' && (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Offline — queued</span>
              </>
            )}
            {saveStatus === 'error' && (
              <span className="text-red-600 dark:text-red-400">Sync pending</span>
            )}
          </div>

          <PaperAppearanceMenu />
          <ThemeToggle variant="icon" />

          <button
            type="button"
            onClick={() => onEditNotebookDetails(notebook)}
            title="Notebook & cover settings"
            className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowDocDrawer(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <FileSearch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Analyze Doc</span>
          </button>

          {readOnly && (
            <span className="hidden md:inline-flex items-center h-9 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs font-medium text-amber-800 dark:text-amber-300 whitespace-nowrap">
              Read-only mode
            </span>
          )}

          <button
            type="button"
            disabled={!pdfExportEnabled}
            onClick={async () => {
              if (!pdfExportEnabled) {
                showToast('PDF exports are currently paused.');
                return;
              }
              if (!readOnly) {
                await flushAllDirtyPages();
              }
              const authz = await authorizePdfExport();
              if (!authz.allowed) {
                showToast(authz.error || 'PDF exports are temporarily paused.');
                return;
              }
              setShowPdfModal(true);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setFocusMode(true)}
            title="Focus writing mode"
            aria-label="Enter focus writing mode"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </header>
      )}

      {/* Minimal Focus Mode Exit Pill */}
      {focusMode && (
        <div className="shrink-0 h-10 bg-white/95 dark:bg-[#11161D]/95 border-b border-slate-200 dark:border-slate-800 px-3 flex items-center justify-between text-xs z-30">
          <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
            {notebook.title}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-slate-500 font-mono-num">
              {saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving...' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Exit Focus
            </button>
          </div>
        </div>
      )}

      {/* Rich-Text Formatting Toolbar */}
      <div className="shrink-0 bg-white dark:bg-[#161B22] border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-1.5 flex items-center gap-0.5 overflow-x-auto z-20">
        <ToolbarBtn icon={Undo2} title="Undo (Ctrl+Z)" onClick={() => execFormat('undo')} />
        <ToolbarBtn icon={Redo2} title="Redo (Ctrl+Y)" onClick={() => execFormat('redo')} />
        <Divider />

        <ToolbarBtn icon={Scissors} title="Cut (Ctrl+X)" onClick={() => void handleClipboardAction('cut')} />
        <ToolbarBtn icon={Copy} title="Copy (Ctrl+C)" onClick={() => void handleClipboardAction('copy')} />
        <ToolbarBtn icon={ClipboardPaste} title="Paste (Ctrl+V)" onClick={() => void handleClipboardAction('paste')} />
        <ToolbarBtn icon={TextSelect} title="Select page (Ctrl+A)" onClick={handleSelectAllPage} />
        <Divider />

        {/* Heading selector */}
        <select
          aria-label="Text block style"
          value={toolbarState.block}
          onMouseDown={saveSelection}
          onFocus={saveSelection}
          onChange={(e) => {
            const val = e.target.value;
            execFormat('formatBlock', val === 'p' ? 'P' : val.toUpperCase());
          }}
          className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-xs text-slate-700 dark:text-slate-200 focus:outline-none shrink-0"
        >
          <option value="p">Normal</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>

        {/* Font family */}
        <select
          aria-label="Font family"
          value={fontFamily}
          onMouseDown={saveSelection}
          onFocus={saveSelection}
          onChange={(e) => handleChangeFontFamily(e.target.value)}
          className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-xs text-slate-700 dark:text-slate-200 max-w-[132px] focus:outline-none shrink-0"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        {/* Font size */}
        <select
          aria-label="Font size"
          value={fontSize}
          onMouseDown={saveSelection}
          onFocus={saveSelection}
          onChange={(e) => handleChangeFontSize(Number(e.target.value))}
          className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-xs font-mono-num text-slate-700 dark:text-slate-200 focus:outline-none shrink-0"
        >
          {FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz}px
            </option>
          ))}
        </select>

        <Divider />
        <ToolbarBtn icon={Bold} title="Bold (Ctrl+B)" active={toolbarState.bold} onClick={() => execFormat('bold')} />
        <ToolbarBtn icon={Italic} title="Italic (Ctrl+I)" active={toolbarState.italic} onClick={() => execFormat('italic')} />
        <ToolbarBtn icon={Underline} title="Underline (Ctrl+U)" active={toolbarState.underline} onClick={() => execFormat('underline')} />
        <ToolbarBtn icon={Strikethrough} title="Strikethrough" active={toolbarState.strike} onClick={() => execFormat('strikeThrough')} />

        <ToolbarBtn
          icon={Palette}
          title="Text color"
          active={openPopover === 'color'}
          onClick={(e) => togglePopover('color', e.currentTarget)}
        />
        <ToolbarBtn
          icon={Highlighter}
          title="Highlight color"
          active={openPopover === 'highlight'}
          onClick={(e) => togglePopover('highlight', e.currentTarget)}
        />

        <Divider />
        <ToolbarBtn icon={AlignLeft} title="Align left" active={toolbarState.align === 'left'} onClick={() => execFormat('justifyLeft')} />
        <ToolbarBtn icon={AlignCenter} title="Align center" active={toolbarState.align === 'center'} onClick={() => execFormat('justifyCenter')} />
        <ToolbarBtn icon={AlignRight} title="Align right" active={toolbarState.align === 'right'} onClick={() => execFormat('justifyRight')} />
        <ToolbarBtn icon={AlignJustify} title="Justify" active={toolbarState.align === 'justify'} onClick={() => execFormat('justifyFull')} />
        <Divider />
        <ToolbarBtn icon={List} title="Bullet list" active={toolbarState.ul} onClick={() => execFormat('insertUnorderedList')} />
        <ToolbarBtn icon={ListOrdered} title="Numbered list" active={toolbarState.ol} onClick={() => execFormat('insertOrderedList')} />
        <ToolbarBtn icon={IndentDecrease} title="Outdent (Shift+Tab)" onClick={() => execFormat('outdent')} />
        <ToolbarBtn icon={IndentIncrease} title="Indent (Tab)" onClick={() => execFormat('indent')} />
        <Divider />

        <ToolbarBtn
          icon={Table2}
          title="Insert table"
          active={openPopover === 'table'}
          onClick={(e) => togglePopover('table', e.currentTarget)}
        />
        <ToolbarBtn
          icon={ImageIcon}
          title={imageUploadsEnabled && !readOnly ? 'Insert image' : 'Image uploads paused'}
          onClick={() => {
            if (readOnly || !imageUploadsEnabled) {
              showToast(readOnly ? 'Editing is paused (read-only mode).' : 'Image uploads are currently paused.');
              return;
            }
            saveSelection();
            setShowImageModal(true);
          }}
        />
        <ToolbarBtn
          icon={Link2}
          title="Insert hyperlink"
          onClick={() => {
            saveSelection();
            setShowLinkModal(true);
          }}
        />
        <ToolbarBtn icon={RemoveFormatting} title="Clear formatting" onClick={() => execFormat('removeFormat')} />
        <Divider />
        <ToolbarBtn icon={ListPlus} title="Insert blank line below" onClick={handleInsertBlankLine} />
        <ToolbarBtn icon={ListMinus} title="Remove blank line" onClick={handleRemoveBlankLine} />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSetParagraphSpacing(1)}
          title="Toggle 1-line spacing below paragraph"
          aria-pressed={activeBlockSpacing === 1}
          className={`h-8 px-2 rounded-md text-[11px] font-mono-num font-medium transition-colors shrink-0 ${
            activeBlockSpacing === 1
              ? 'bg-[#1E3A5F] text-white dark:bg-blue-600'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          1L
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSetParagraphSpacing(2)}
          title="Toggle 2-line spacing below paragraph"
          aria-pressed={activeBlockSpacing === 2}
          className={`h-8 px-2 rounded-md text-[11px] font-mono-num font-medium transition-colors shrink-0 ${
            activeBlockSpacing === 2
              ? 'bg-[#1E3A5F] text-white dark:bg-blue-600'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          2L
        </button>
        <ToolbarBtn icon={Pilcrow} title="Insert new paragraph below" onClick={handleInsertParagraphBelow} />
        <ToolbarBtn icon={ArrowUp} title="Move paragraph/block up" onClick={() => handleMoveActiveBlock('up')} />
        <ToolbarBtn icon={ArrowDown} title="Move paragraph/block down" onClick={() => handleMoveActiveBlock('down')} />
        <Divider />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void addNewPageAt(activePageIndex, '', true)}
          title="Insert manual page break (Ctrl+Enter)"
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Page Break</span>
        </button>
      </div>

      {/* Contextual Table Controls Bar */}
      {activeTableCell && (
        <div className="shrink-0 bg-blue-50/90 dark:bg-blue-950/50 border-b border-blue-200 dark:border-blue-900 px-3 sm:px-5 py-1.5 flex items-center gap-1.5 overflow-x-auto text-xs z-20">
          <span className="inline-flex items-center gap-1 font-medium text-blue-900 dark:text-blue-200 mr-1 whitespace-nowrap">
            <Table2 className="w-3.5 h-3.5" />
            Table
          </span>
          <ContextBtn label="+ Row Above" onClick={() => mutateActiveTable('addRowAbove')} />
          <ContextBtn label="+ Row Below" onClick={() => mutateActiveTable('addRowBelow')} />
          <ContextBtn label="− Row" onClick={() => mutateActiveTable('delRow')} icon={Rows3} />
          <span className="h-4 w-px bg-blue-200 dark:bg-blue-800 mx-0.5" />
          <ContextBtn label="+ Col Left" onClick={() => mutateActiveTable('addColLeft')} />
          <ContextBtn label="+ Col Right" onClick={() => mutateActiveTable('addColRight')} />
          <ContextBtn label="− Col" onClick={() => mutateActiveTable('delCol')} icon={Columns3} />
          <span className="h-4 w-px bg-blue-200 dark:bg-blue-800 mx-0.5" />
          <ContextBtn label="Delete Table" danger onClick={() => mutateActiveTable('delTable')} />
        </div>
      )}

      {/* Contextual Image Resize / Align Bar */}
      {selectedImage && (
        <div className="shrink-0 bg-slate-100 dark:bg-[#1E242E] border-b border-slate-300 dark:border-slate-700 px-3 sm:px-5 py-1.5 flex items-center gap-2 overflow-x-auto text-xs z-20">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
            <ImageIcon className="w-3.5 h-3.5" />
            Image
          </span>
          {[25, 50, 75, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => updateSelectedImageStyle({ widthPct: pct })}
              className={`px-2 py-1 rounded font-mono-num transition-colors ${
                Math.abs(selectedImageWidthPct - pct) <= 4
                  ? 'bg-[#1E3A5F] text-white'
                  : 'bg-white dark:bg-[#0D1117] border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
              }`}
            >
              {pct}%
            </button>
          ))}
          <input
            type="range"
            min={15}
            max={100}
            value={selectedImageWidthPct}
            aria-label="Image width percentage"
            onChange={(e) => updateSelectedImageStyle({ widthPct: Number(e.target.value) })}
            className="w-24 accent-[#1E3A5F]"
          />
          <span className="font-mono-num text-slate-600 dark:text-slate-400 w-9 text-right">
            {selectedImageWidthPct}%
          </span>
          <span className="h-4 w-px bg-slate-300 dark:bg-slate-600 mx-0.5" />
          <ContextBtn
            label="Left"
            active={selectedImageAlign === 'left'}
            onClick={() => updateSelectedImageStyle({ align: 'left' })}
          />
          <ContextBtn
            label="Center"
            active={selectedImageAlign === 'center'}
            onClick={() => updateSelectedImageStyle({ align: 'center' })}
          />
          <ContextBtn
            label="Right"
            active={selectedImageAlign === 'right'}
            onClick={() => updateSelectedImageStyle({ align: 'right' })}
          />
          <span className="h-4 w-px bg-slate-300 dark:bg-slate-600 mx-0.5" />
          <ContextBtn label="Move Up" icon={ArrowUp} onClick={() => moveSelectedImage('up')} />
          <ContextBtn label="Move Down" icon={ArrowDown} onClick={() => moveSelectedImage('down')} />
          <span className="h-4 w-px bg-slate-300 dark:bg-slate-600 mx-0.5" />
          <ContextBtn label="Remove" danger onClick={deleteSelectedImage} />
        </div>
      )}

      {/* Anchored Fixed Popovers (never clipped by toolbar scroll) */}
      {openPopover === 'color' && (
        <div
          style={{ top: popoverPos.top, left: popoverPos.left }}
          className="fixed p-2 bg-white dark:bg-[#1E242E] rounded-lg border border-slate-200 dark:border-slate-700 shadow-xl grid grid-cols-4 gap-1.5 z-50"
          onMouseDown={(e) => e.preventDefault()}
        >
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              title={c}
              onClick={() => {
                execFormat('foreColor', c);
                setOpenPopover(null);
              }}
              style={{ backgroundColor: c }}
              className="w-6 h-6 rounded border border-slate-300 dark:border-slate-600 hover:scale-110 transition-transform"
            />
          ))}
        </div>
      )}

      {openPopover === 'highlight' && (
        <div
          style={{ top: popoverPos.top, left: popoverPos.left }}
          className="fixed p-2 bg-white dark:bg-[#1E242E] rounded-lg border border-slate-200 dark:border-slate-700 shadow-xl flex gap-1.5 z-50"
          onMouseDown={(e) => e.preventDefault()}
        >
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              title={c === 'transparent' ? 'No highlight' : c}
              onClick={() => {
                execFormat('hiliteColor', c);
                setOpenPopover(null);
              }}
              style={{ backgroundColor: c === 'transparent' ? '#FFFFFF' : c }}
              className="w-6 h-6 rounded border border-slate-300 dark:border-slate-600 flex items-center justify-center text-[10px] text-slate-500 hover:scale-110 transition-transform"
            >
              {c === 'transparent' ? '×' : ''}
            </button>
          ))}
        </div>
      )}

      {openPopover === 'table' && (
        <div
          style={{ top: popoverPos.top, left: popoverPos.left }}
          className="fixed p-3 bg-white dark:bg-[#1E242E] rounded-lg border border-slate-200 dark:border-slate-700 shadow-xl z-50"
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-2 font-mono-num">
            {hoverTable.r} × {hoverTable.c} Table
          </div>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((r) =>
              [1, 2, 3, 4, 5].map((c) => {
                const active = r <= hoverTable.r && c <= hoverTable.c;
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onMouseEnter={() => setHoverTable({ r, c })}
                    onClick={() => handleInsertTable(r, c)}
                    className={`w-5 h-5 rounded-[2px] border transition-colors ${
                      active
                        ? 'bg-blue-100 border-blue-500 dark:bg-blue-900/60'
                        : 'bg-slate-50 border-slate-300 dark:bg-slate-800 dark:border-slate-600'
                    }`}
                  />
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Main Desk Viewport */}
      <main
        className="flex-1 overflow-auto py-8 px-3 sm:px-6"
        onClick={(e) => {
          if (openPopover) setOpenPopover(null);
          if (!(e.target as HTMLElement).closest('img')) {
            clearSelectedImage();
          }
        }}
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center h-80 gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1E3A5F] dark:text-blue-400" />
            <span className="text-sm">Opening notebook pages...</span>
          </div>
        ) : loadError ? (
          <div className="max-w-md mx-auto mt-16 p-6 bg-white dark:bg-[#161B22] rounded-xl border border-red-200 dark:border-red-900/60 text-center">
            <p className="text-sm text-red-700 dark:text-red-300 mb-4">{loadError}</p>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 text-sm font-medium bg-[#1E3A5F] text-white rounded-lg"
            >
              Return to Dashboard
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-10 pb-24">
            {/* Optional Cover Page Sheet */}
            {showCoverInView && (
              <div
                style={{
                  width: layout.widthPx * zoom,
                  height: layout.heightPx * zoom,
                }}
                className="relative shrink-0"
              >
                <div
                  style={{
                    width: layout.widthPx,
                    height: layout.heightPx,
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                    backgroundColor: notebook.coverColor,
                  }}
                  className="cover-linen rounded-r-xl rounded-l-[4px] shadow-[0_14px_38px_rgba(15,23,42,0.22)] relative overflow-hidden p-16 flex flex-col justify-between"
                >
                  <div className="absolute inset-y-0 left-0 w-8 bg-black/22 border-r border-white/15" />
                  <div
                    className="absolute inset-10 left-16 border rounded-[4px] opacity-45 pointer-events-none"
                    style={{ borderColor: notebook.coverAccent }}
                  />
                  <div className="relative z-10 pl-10 pt-4 flex items-center justify-between">
                    <span
                      className="text-xs font-semibold uppercase tracking-[0.18em]"
                      style={{ color: notebook.coverAccent }}
                    >
                      CopyBook · {notebook.paperSize}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCoverInView(false)}
                      className="text-xs text-white/75 hover:text-white underline"
                    >
                      Hide cover preview
                    </button>
                  </div>

                  <div className="relative z-10 ml-10 mr-4 bg-white rounded-lg p-12 shadow-lg text-center border border-slate-200/80">
                    <div
                      className="text-xs font-semibold uppercase tracking-[0.2em] mb-4"
                      style={{ color: notebook.coverColor }}
                    >
                      {notebook.subject}
                    </div>
                    <h1 className="font-editorial text-5xl font-bold text-slate-900 leading-tight mb-4">
                      {notebook.title}
                    </h1>
                    {notebook.description && (
                      <p className="text-base text-slate-600 max-w-md mx-auto">
                        {notebook.description}
                      </p>
                    )}
                  </div>

                  <div className="relative z-10 ml-10 mr-4 space-y-4 text-white">
                    {[
                      { label: 'Student', val: notebook.studentName || '—' },
                      { label: 'Institution', val: notebook.institution || '—' },
                      { label: 'Semester', val: notebook.semester || '—' },
                      { label: 'Academic Year', val: notebook.academicYear || '—' },
                    ].map((row) => (
                      <div key={row.label} className="flex items-baseline gap-4">
                        <span
                          className="w-32 text-xs uppercase tracking-wider shrink-0"
                          style={{ color: notebook.coverAccent }}
                        >
                          {row.label}
                        </span>
                        <span className="flex-1 border-b border-white/40 pb-1 text-base font-medium">
                          {row.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Physical Paginated Notebook Sheets */}
            {pages.map((pg, idx) => {
              const isCurrent = idx === activePageIndex;
              return (
                <div
                  key={pg.id}
                  id={`copybook-sheet-${pg.id}`}
                  style={{
                    width: layout.widthPx * zoom,
                    height: layout.heightPx * zoom,
                  }}
                  className="relative shrink-0"
                  onFocusCapture={() => setActivePageIndex(idx)}
                  onMouseDown={() => setActivePageIndex(idx)}
                >
                  <div
                    style={{
                      width: layout.widthPx,
                      height: layout.heightPx,
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top left',
                      fontFamily,
                      fontSize: `${fontSize}px`,
                    }}
                    className={`paper-sheet ${isDarkPaper ? 'paper-dark' : ''} rounded-[3px] flex flex-col transition-shadow ${
                      isCurrent ? 'ring-2 ring-blue-500/25' : ''
                    }`}
                  >
                    {/* Top Paper Header Margin (exact multiple of LINE_HEIGHT_PX = 84px) */}
                    <div
                      style={{
                        height: layout.headerHPx,
                        paddingLeft: layout.template === 'ruled' ? layout.contentLeftPx : layout.contentLeftPx,
                        paddingRight: layout.contentRightPx,
                      }}
                      className={`shrink-0 flex items-end justify-between pb-2.5 relative ${
                        notebook.template === 'ruled'
                          ? isDarkPaper
                            ? 'border-b-[3px] border-double border-red-400/75'
                            : 'border-b-[3px] border-double border-red-400/80'
                          : notebook.template === 'cornell'
                          ? isDarkPaper
                            ? 'border-b border-slate-500/75'
                            : 'border-b border-slate-400/75'
                          : isDarkPaper
                          ? 'border-b border-slate-700/80'
                          : 'border-b border-slate-200/75'
                      }`}
                    >
                      <div
                        className={`text-xs font-medium truncate max-w-[65%] ${
                          isDarkPaper ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {notebook.subject} — {notebook.title}
                      </div>
                      <div
                        className={`flex items-center gap-2 text-xs ${
                          isDarkPaper ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        <span className="shrink-0">Date:</span>
                        <input
                          type="text"
                          value={pg.headerDate || ''}
                          onChange={(e) => handleDateChange(pg.id, e.target.value)}
                          placeholder="___/___/____"
                          className={`w-28 bg-transparent border-b text-xs font-mono-num focus:outline-none focus:border-blue-500 text-right ${
                            isDarkPaper
                              ? 'border-slate-500 text-slate-100 placeholder:text-slate-500'
                              : 'border-slate-300 text-slate-700'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Vertical Red Left Margin Line for Ruled Paper */}
                    {notebook.template === 'ruled' && (
                      <div
                        aria-hidden="true"
                        style={{ left: layout.marginLineXPx }}
                        className="absolute inset-y-0 w-[1.5px] bg-red-400/70 pointer-events-none z-10"
                      />
                    )}

                    {/* Writable Sheet Body (exact integer number of 28px ruled rows) */}
                    {notebook.template === 'cornell' ? (
                      <div className="flex flex-col shrink-0" style={{ height: layout.bodyHeightPx + layout.summaryHPx }}>
                        <div className="flex shrink-0" style={{ height: layout.bodyHeightPx }}>
                          {/* Cue Column */}
                          <div
                            style={{ width: '27%' }}
                            className={`border-r-[1.5px] px-4 pt-2 flex flex-col min-h-0 ${
                              isDarkPaper ? 'border-red-400/75' : 'border-red-400/70'
                            }`}
                          >
                            <span
                              className={`text-[10px] font-bold tracking-wider uppercase mb-1 shrink-0 select-none ${
                                isDarkPaper ? 'text-slate-400' : 'text-slate-400'
                              }`}
                            >
                              Cues &amp; Questions
                            </span>
                            <div
                              ref={(el) => {
                                cueRefs.current[pg.id] = el;
                              }}
                              contentEditable={!readOnly}
                              suppressContentEditableWarning
                              data-placeholder="Key terms, questions..."
                              onInput={() => handleFieldInput(pg.id, idx, 'cueHtml')}
                              onBlur={() => void persistPage(pg.id)}
                              style={{ fontSize: `${Math.max(12, fontSize - 1)}px`, lineHeight: '28px' }}
                              className={`notebook-editable flex-1 overflow-hidden ${
                                isDarkPaper ? 'text-slate-200' : 'text-slate-700'
                              }`}
                            />
                          </div>

                          {/* Main Notes Column */}
                          <div
                            className="flex-1 paper-ruled-bg px-6 flex flex-col min-h-0 cursor-text"
                            onClick={(e) => {
                              if (e.target === e.currentTarget) {
                                positionCaretAtRuledLine(pg.id, idx, e.clientY, true);
                              }
                            }}
                          >
                            <div
                              ref={(el) => {
                                editorRefs.current[pg.id] = el;
                              }}
                              contentEditable={!readOnly}
                              suppressContentEditableWarning
                              data-placeholder={idx === 0 ? 'Write your main lecture notes here...' : ''}
                              onInput={() => handleFieldInput(pg.id, idx, 'contentHtml')}
                              onPaste={(e) => handlePaste(e, idx, pg.id)}
                              onClick={(e) => handleEditorClick(e, pg.id, idx)}
                              onKeyDown={(e) => void handleEditorKeyDown(e, idx, pg)}
                              onKeyUp={refreshToolbarState}
                              onBlur={() => void persistPage(pg.id)}
                              style={{ ...editableTypographyVars, height: layout.bodyHeightPx }}
                              className={`notebook-editable overflow-hidden ${
                                isDarkPaper ? 'text-slate-100' : 'text-slate-900'
                              }`}
                            />
                          </div>
                        </div>

                        {/* Bottom Summary Zone */}
                        <div
                          style={{ height: layout.summaryHPx }}
                          className={`shrink-0 border-t px-6 py-3 flex flex-col ${
                            isDarkPaper
                              ? 'border-slate-500/75 bg-slate-900/35'
                              : 'border-slate-400/75 bg-slate-50/40'
                          }`}
                        >
                          <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400 mb-1 shrink-0 select-none">
                            Summary
                          </span>
                          <div
                            ref={(el) => {
                              summaryRefs.current[pg.id] = el;
                            }}
                            contentEditable={!readOnly}
                            suppressContentEditableWarning
                            data-placeholder="Synthesize the main takeaway of this page in 2–3 sentences..."
                            onInput={() => handleFieldInput(pg.id, idx, 'summaryHtml')}
                            onBlur={() => void persistPage(pg.id)}
                            style={{ fontSize: `${Math.max(12, fontSize - 1)}px`, lineHeight: '22px' }}
                            className={`notebook-editable flex-1 overflow-hidden ${
                              isDarkPaper ? 'text-slate-200' : 'text-slate-800'
                            }`}
                          />
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          height: layout.bodyHeightPx,
                          paddingLeft: layout.contentLeftPx,
                          paddingRight: layout.contentRightPx,
                        }}
                        className={`shrink-0 ${paperBgClass} cursor-text relative`}
                        onClick={(e) => {
                          if (e.target === e.currentTarget) {
                            positionCaretAtRuledLine(pg.id, idx, e.clientY, true);
                          }
                        }}
                      >
                        <div
                          ref={(el) => {
                            editorRefs.current[pg.id] = el;
                          }}
                          contentEditable={!readOnly}
                          suppressContentEditableWarning
                          data-placeholder={
                            idx === 0
                              ? 'Click any ruled line to start writing... Text aligns line-by-line and continues automatically onto the next sheet.'
                              : ''
                          }
                          onInput={() => handleFieldInput(pg.id, idx, 'contentHtml')}
                          onPaste={(e) => handlePaste(e, idx, pg.id)}
                          onClick={(e) => handleEditorClick(e, pg.id, idx)}
                          onKeyDown={(e) => void handleEditorKeyDown(e, idx, pg)}
                          onKeyUp={refreshToolbarState}
                          onBlur={() => void persistPage(pg.id)}
                          style={{ ...editableTypographyVars, height: layout.bodyHeightPx }}
                          className={`notebook-editable overflow-hidden ${
                            isDarkPaper ? 'text-slate-100' : 'text-slate-900'
                          }`}
                        />
                      </div>
                    )}

                    {/* Sheet Footer */}
                    <div
                      style={{ height: layout.footerHPx }}
                      className={`shrink-0 px-8 flex items-center justify-between text-xs select-none ${
                        isDarkPaper ? 'text-slate-400' : 'text-slate-400'
                      }`}
                    >
                      <span className="font-mono-num">{notebook.paperSize}</span>
                      <span
                        className={`font-mono-num font-medium ${
                          isDarkPaper ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Page {pg.pageNumber} of {pages.length}
                      </span>
                      {pages.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setPageToDelete(pg)}
                          title={`Delete page ${pg.pageNumber}`}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-red-500 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="w-4" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Append New Sheet CTA */}
            <button
              type="button"
              onClick={() => void addNewPageAt(pages.length - 1, '', true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white dark:bg-[#161B22] border border-slate-300 dark:border-slate-700 hover:border-[#1E3A5F] text-sm font-medium text-slate-700 dark:text-slate-200 shadow-sm transition-colors"
            >
              <FilePlus2 className="w-4 h-4" />
              Add New Page
            </button>
          </div>
        )}
      </main>

      {/* Bottom Compact Page Navigation & Zoom Bar */}
      <footer className="min-h-12 pb-safe shrink-0 bg-white dark:bg-[#11161D] border-t border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 z-20">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activePageIndex === 0}
            onClick={() => jumpToPage(activePageIndex - 1)}
            aria-label="Previous page"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
            Page {Math.min(activePageIndex + 1, Math.max(1, pages.length))} / {Math.max(1, pages.length)}
            <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
              {' · '}Line {Math.min(activeLineNumber, layout.lineCount)}/{layout.lineCount}
            </span>
          </span>
          <button
            type="button"
            disabled={activePageIndex >= pages.length - 1}
            onClick={() => jumpToPage(activePageIndex + 1)}
            aria-label="Next page"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {notebook.includeCover && (
            <button
              type="button"
              onClick={() => setShowCoverInView((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1 ml-2 px-2.5 py-1 text-xs font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {showCoverInView ? 'Hide Cover' : 'Show Cover'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono-num text-slate-600 dark:text-slate-400 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void addNewPageAt(activePageIndex, '', true)}
            className="ml-2 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Page
          </button>
        </div>
      </footer>

      {/* Subtle transient feedback toast */}
      {toastMsg && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-slate-900 text-white text-xs font-medium shadow-lg pointer-events-none">
          {toastMsg}
        </div>
      )}

      {/* Hyperlink Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <form
            onSubmit={handleInsertLink}
            className="bg-white dark:bg-[#161B22] rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-sm p-5 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Insert Hyperlink
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                URL (https:// or http://)
              </label>
              <input
                type="url"
                required
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Link text (optional)
              </label>
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Reference link"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLinkModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium bg-[#1E3A5F] text-white rounded-lg"
              >
                Insert Link
              </button>
            </div>
          </form>
        </div>
      )}

      <ImageInsertModal
        open={showImageModal}
        onClose={() => setShowImageModal(false)}
        onInsert={(src, alt) => {
          const safeAlt = alt.replace(/"/g, '&quot;');
          insertHtmlIntoActivePage(
            `<img src="${src}" alt="${safeAlt}" style="width:75%;height:auto;" referrerpolicy="no-referrer" /><p><br></p>`
          );
        }}
      />

      <DocumentAnalyzerDrawer
        open={showDocDrawer}
        uid={uid}
        notebookId={notebook.id}
        onClose={() => setShowDocDrawer(false)}
        onInsertHtml={(html) => insertHtmlIntoActivePage(`${html}<p><br></p>`)}
      />

      <PdfExportModal
        open={showPdfModal}
        uid={uid}
        notebook={notebook}
        pages={pages}
        defaultPaperStyle={resolvedPaperMode}
        onClose={() => setShowPdfModal(false)}
      />

      <DeleteConfirmModal
        open={Boolean(pageToDelete)}
        title={`Delete page ${pageToDelete?.pageNumber ?? ''}?`}
        description="This page and its written content will be removed permanently. Remaining pages will be renumbered automatically."
        confirmLabel="Delete page"
        busy={deletingPage}
        onCancel={() => setPageToDelete(null)}
        onConfirm={() => void handleConfirmDeletePage()}
      />
    </div>
  );
};

const ToolbarBtn: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  active?: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}> = ({ icon: Icon, title, active = false, onClick }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    aria-pressed={active}
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
    className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors shrink-0 ${
      active
        ? 'bg-[#1E3A5F] text-white dark:bg-blue-600'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`}
  >
    <Icon className="w-4 h-4" />
  </button>
);

const ContextBtn: React.FC<{
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}> = ({ label, icon: Icon, active = false, danger = false, onClick }) => (
  <button
    type="button"
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors ${
      danger
        ? 'bg-white dark:bg-[#0D1117] border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50'
        : active
        ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
        : 'bg-white dark:bg-[#0D1117] border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
    }`}
  >
    {Icon && <Icon className="w-3 h-3" />}
    {label}
  </button>
);

const Divider: React.FC = () => (
  <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1 shrink-0" aria-hidden="true">
    <Minus className="hidden" />
  </span>
);
