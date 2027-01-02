import { NotebookTemplate, PAPER_DIMENSIONS, PaperSize } from '../types/notebook';

/** Standard CSS 96 DPI conversion: 1 CSS px in millimeters. */
export const PX_TO_MM = 25.4 / 96;

/** Exact vertical rhythm shared by both the live editor and vector PDF export. */
export const LINE_HEIGHT_PX = 28;
export const HEADER_H_PX = 84; // Exact multiple of 28 (3 lines)
export const MIN_FOOTER_H_PX = 54;
export const CORNELL_SUMMARY_H_PX = 128;
export const CORNELL_CUE_RATIO = 0.27;

/** Ruled margin & writing boundary constants in CSS px. */
export const RULED_MARGIN_LINE_X_PX = 76;
export const RULED_CONTENT_LEFT_PX = 90;
export const NON_RULED_CONTENT_LEFT_PX = 48;
export const CONTENT_RIGHT_PX = 40;

/**
 * How far above each horizontal blue rule (in CSS px) the text baseline sits.
 * Keeping this consistent between CSS and jsPDF prevents floating/overlapping text.
 */
export const BASELINE_ABOVE_RULE_PX = 5.5;

export const pxToMm = (px: number): number => px * PX_TO_MM;
export const cssPxToPt = (px: number): number => px * 0.75;

/** Snaps a height in pixels up to the nearest integer multiple of LINE_HEIGHT_PX. */
export function snapHeightToGridPx(heightPx: number): number {
  if (heightPx <= 0) return 0;
  return Math.ceil((heightPx - 0.5) / LINE_HEIGHT_PX) * LINE_HEIGHT_PX;
}

/** Returns a grid-aligned line height (1x or 2x LINE_HEIGHT_PX) for any font size. */
export function getAlignedLineHeightPx(fontSizePx: number): number {
  return fontSizePx > 20 ? LINE_HEIGHT_PX * 2 : LINE_HEIGHT_PX;
}

/**
 * Maps a screen/touch clientY coordinate to a zero-based ruled line index,
 * accurately compensating for any CSS transform: scale(zoom) on the sheet.
 */
export function clientYToLineIndex(
  clientY: number,
  containerTopPx: number,
  logicalHeightPx: number,
  renderedHeightPx: number,
  lineCount: number
): number {
  const safeLineCount = Math.max(1, lineCount);
  const scale =
    logicalHeightPx > 0 && renderedHeightPx > 0 ? renderedHeightPx / logicalHeightPx : 1;
  const localY = (clientY - containerTopPx) / scale;
  const rawIdx = Math.floor(localY / LINE_HEIGHT_PX);
  return Math.max(0, Math.min(safeLineCount - 1, rawIdx));
}

/**
 * Counts how many full LINE_HEIGHT_PX rows are occupied by content of a given
 * unscaled pixel height (ignoring sub-pixel rounding noise).
 */
export function countOccupiedLines(occupiedHeightPx: number): number {
  if (occupiedHeightPx <= 1) return 0;
  return Math.ceil((occupiedHeightPx - 1) / LINE_HEIGHT_PX);
}

/**
 * Reads intentional extra paragraph spacing lines shared by the live editor and
 * PDF exporter. Recognizes `nb-space-1` (1 line), `nb-space-2` (2 lines), and
 * explicit pixel `margin-bottom` values that are near whole line multiples.
 */
export function getBlockSpacingLines(
  className = '',
  styleMarginBottom = ''
): number {
  const tokens = className.split(/\s+/);
  if (tokens.includes('nb-space-2')) return 2;
  if (tokens.includes('nb-space-1')) return 1;

  const trimmed = (styleMarginBottom || '').trim().toLowerCase();
  if (!trimmed) return 0;
  const pxMatch = trimmed.match(/^([\d.]+)px$/);
  if (pxMatch) {
    const px = Number(pxMatch[1]);
    if (px >= LINE_HEIGHT_PX * 0.75) {
      return Math.min(4, Math.round(px / LINE_HEIGHT_PX));
    }
  }
  return 0;
}

export interface PaperLayout {
  paperSize: PaperSize;
  template: NotebookTemplate;
  widthPx: number;
  heightPx: number;
  mmWidth: number;
  mmHeight: number;
  headerHPx: number;
  footerHPx: number;
  summaryHPx: number;
  bodyHeightPx: number;
  lineCount: number;
  lineHeightPx: number;
  marginLineXPx: number;
  contentLeftPx: number;
  contentRightPx: number;
  contentWidthPx: number;
  // Millimeter equivalents for jsPDF
  headerHMm: number;
  footerHMm: number;
  summaryHMm: number;
  bodyHeightMm: number;
  lineHeightMm: number;
  marginLineXMm: number;
  contentLeftMm: number;
  contentRightMm: number;
  contentWidthMm: number;
  baselineAboveRuleMm: number;
  cueRightXMm: number;
  summaryTopYMm: number;
}

export function getPaperLayout(
  paperSize: PaperSize,
  template: NotebookTemplate
): PaperLayout {
  const dims = PAPER_DIMENSIONS[paperSize] || PAPER_DIMENSIONS.A4;
  const summaryHPx = template === 'cornell' ? CORNELL_SUMMARY_H_PX : 0;
  const availableBodyPx = dims.heightPx - HEADER_H_PX - summaryHPx - MIN_FOOTER_H_PX;
  const lineCount = Math.max(1, Math.floor(availableBodyPx / LINE_HEIGHT_PX));
  const bodyHeightPx = lineCount * LINE_HEIGHT_PX;
  const footerHPx = dims.heightPx - HEADER_H_PX - summaryHPx - bodyHeightPx;

  const contentLeftPx = template === 'ruled' ? RULED_CONTENT_LEFT_PX : NON_RULED_CONTENT_LEFT_PX;
  const contentRightPx = CONTENT_RIGHT_PX;
  const contentWidthPx = dims.widthPx - contentLeftPx - contentRightPx;

  const headerHMm = pxToMm(HEADER_H_PX);
  const bodyHeightMm = pxToMm(bodyHeightPx);
  const summaryHMm = pxToMm(summaryHPx);
  const footerHMm = pxToMm(footerHPx);
  const lineHeightMm = pxToMm(LINE_HEIGHT_PX);
  const cueRightXMm = dims.mmWidth * CORNELL_CUE_RATIO;
  const summaryTopYMm = headerHMm + bodyHeightMm;

  return {
    paperSize,
    template,
    widthPx: dims.widthPx,
    heightPx: dims.heightPx,
    mmWidth: dims.mmWidth,
    mmHeight: dims.mmHeight,
    headerHPx: HEADER_H_PX,
    footerHPx,
    summaryHPx,
    bodyHeightPx,
    lineCount,
    lineHeightPx: LINE_HEIGHT_PX,
    marginLineXPx: RULED_MARGIN_LINE_X_PX,
    contentLeftPx,
    contentRightPx,
    contentWidthPx,
    headerHMm,
    footerHMm,
    summaryHMm,
    bodyHeightMm,
    lineHeightMm,
    marginLineXMm: pxToMm(RULED_MARGIN_LINE_X_PX),
    contentLeftMm: pxToMm(contentLeftPx),
    contentRightMm: pxToMm(contentRightPx),
    contentWidthMm: pxToMm(contentWidthPx),
    baselineAboveRuleMm: pxToMm(BASELINE_ABOVE_RULE_PX),
    cueRightXMm,
    summaryTopYMm,
  };
}
