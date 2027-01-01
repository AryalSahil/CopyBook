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
