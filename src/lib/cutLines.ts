import type { Size } from './cardSize';
import { computeFoldSpacing, computeSpacing, resolveGrid, type FoldGrid } from './layout';
import type { LayoutSettings } from './settings';
import { mmToPt } from './units';

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CutLines {
  /** Grosor en puntos. */
  lineWidth: number;
  segments: Segment[];
}

/** Hueco entre las marcas normales y la carta, y largo de los brazos de las cruces (en pt). */
const LINE_GAP = 1;
const CROSS_ARM = 5;

/**
 * Líneas de corte de una página, como en bgwPDF_DoWork: se trazan para toda la rejilla con el
 * tamaño de la primera carta de la página y la posición calculada con la carta de referencia.
 */
export function cutLines(
  settings: LayoutSettings,
  pageCard: Size,
  reference: Size,
): CutLines | null {
  const { enabled, style, widthHundredthsMm } = settings.cutLines;
  if (!enabled) return null;

  const grid = resolveGrid(settings);
  const { left: L, top: T, sepX, sepY } = computeSpacing(settings, grid, reference);
  const { width: W, height: H } = grid.page;
  const { width: w, height: h } = pageCard;
  const segments: Segment[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    segments.push({ x1, y1, x2, y2 });

  for (let m = 0; m < grid.columns; m++) {
    for (const x of [L + (w + sepX) * m, L + w + (w + sepX) * m]) {
      if (style === 'normal') {
        line(x, H, x, H - T + LINE_GAP);
        line(x, T - LINE_GAP, x, 0);
      } else if (style === 'full') {
        line(x, H, x, 0);
      } else {
        line(x, H, x, H - T - CROSS_ARM);
        line(x, T + CROSS_ARM, x, 0);
      }
    }
    if (style === 'cross') {
      for (let n = 1; n < grid.rows; n++) {
        for (const y of [T + h * n + sepY * (n - 1), T + (h + sepY) * n]) {
          for (const x of [L + (w + sepX) * m, L + w + (w + sepX) * m]) {
            line(x, y - CROSS_ARM, x, y + CROSS_ARM);
          }
        }
      }
    }
  }

  for (let m = 0; m < grid.rows; m++) {
    for (const y of [H - T - (h + sepY) * m, H - T - h - (h + sepY) * m]) {
      if (style === 'normal') {
        line(0, y, L - LINE_GAP, y);
        line(W - L + LINE_GAP, y, W, y);
      } else if (style === 'full') {
        line(0, y, W, y);
      } else {
        line(0, y, L + CROSS_ARM, y);
        line(W - L - CROSS_ARM, y, W, y);
      }
    }
    if (style === 'cross') {
      for (let n = 1; n < grid.columns; n++) {
        for (const x of [L + w * n + sepX * (n - 1), L + (w + sepX) * n]) {
          for (const y of [H - T - (h + sepY) * m, H - T - h - (h + sepY) * m]) {
            line(x - CROSS_ARM, y, x + CROSS_ARM, y);
          }
        }
      }
    }
  }

  return { lineWidth: mmToPt(widthHundredthsMm / 100), segments };
}

/**
 * Líneas de corte con reversos para doblar: se calculan para la mitad de frentes sin cruzar la
 * línea de doblez y se reflejan exactamente en la mitad de reversos.
 */
export function foldCutLines(
  settings: LayoutSettings,
  fold: FoldGrid,
  pageCard: Size,
  reference: Size,
): CutLines | null {
  const { enabled, style, widthHundredthsMm } = settings.cutLines;
  if (!enabled) return null;

  const { left: L, top: T, sepX, sepY } = computeFoldSpacing(settings, fold, reference);
  const { width: W, height: H } = fold.page;
  const { width: w, height: h } = pageCard;
  const { columns, rows, axis } = fold;
  const front: Segment[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number) => front.push({ x1, y1, x2, y2 });

  const xRight = L + w * columns + sepX * (columns - 1);
  const yTop = H - T;
  const yBot = H - T - h * rows - sepY * (rows - 1);

  if (axis === 'horizontal') {
    const yMin = H / 2 + LINE_GAP;
    for (let m = 0; m < columns; m++) {
      for (const x of [L + (w + sepX) * m, L + w + (w + sepX) * m]) {
        if (style === 'normal') {
          line(x, H, x, yTop + LINE_GAP);
          if (yBot - LINE_GAP > yMin) line(x, yBot - LINE_GAP, x, yMin);
        } else if (style === 'full') {
          line(x, H, x, yMin);
        } else {
          line(x, H, x, yTop - CROSS_ARM);
          line(x, yBot + CROSS_ARM, x, Math.max(yMin, yBot - CROSS_ARM));
        }
      }
      if (style === 'cross') {
        for (let n = 1; n < rows; n++) {
          for (const y of [H - T - h * n - sepY * (n - 1), H - T - (h + sepY) * n]) {
            for (const x of [L + (w + sepX) * m, L + w + (w + sepX) * m]) {
              line(x, Math.max(yMin, y - CROSS_ARM), x, y + CROSS_ARM);
            }
          }
        }
      }
    }
    for (let r = 0; r < rows; r++) {
      for (const y of [H - T - (h + sepY) * r, H - T - h - (h + sepY) * r]) {
        if (style === 'normal') {
          line(0, y, L - LINE_GAP, y);
          line(xRight + LINE_GAP, y, W, y);
        } else if (style === 'full') {
          line(0, y, W, y);
        } else {
          line(0, y, L + CROSS_ARM, y);
          line(xRight - CROSS_ARM, y, W, y);
        }
      }
      if (style === 'cross') {
        for (let n = 1; n < columns; n++) {
          for (const x of [L + w * n + sepX * (n - 1), L + (w + sepX) * n]) {
            for (const y of [H - T - (h + sepY) * r, H - T - h - (h + sepY) * r]) {
              line(x - CROSS_ARM, y, x + CROSS_ARM, y);
            }
          }
        }
      }
    }
    const back = front.map((s) => ({ x1: s.x1, y1: H - s.y1, x2: s.x2, y2: H - s.y2 }));
    return { lineWidth: mmToPt(widthHundredthsMm / 100), segments: [...front, ...back] };
  }

  const xMax = W / 2 - LINE_GAP;
  for (let r = 0; r < rows; r++) {
    for (const y of [H - T - (h + sepY) * r, H - T - h - (h + sepY) * r]) {
      if (style === 'normal') {
        line(0, y, L - LINE_GAP, y);
        if (xRight + LINE_GAP < xMax) line(xRight + LINE_GAP, y, xMax, y);
      } else if (style === 'full') {
        line(0, y, xMax, y);
      } else {
        line(0, y, L + CROSS_ARM, y);
        line(xRight - CROSS_ARM, y, Math.min(xMax, xRight + CROSS_ARM), y);
      }
    }
    if (style === 'cross') {
      for (let n = 1; n < columns; n++) {
        for (const x of [L + w * n + sepX * (n - 1), L + (w + sepX) * n]) {
          for (const y of [H - T - (h + sepY) * r, H - T - h - (h + sepY) * r]) {
            line(x - CROSS_ARM, y, Math.min(xMax, x + CROSS_ARM), y);
          }
        }
      }
    }
  }
  for (let m = 0; m < columns; m++) {
    for (const x of [L + (w + sepX) * m, L + w + (w + sepX) * m]) {
      if (style === 'normal') {
        line(x, H, x, yTop + LINE_GAP);
        line(x, yBot - LINE_GAP, x, 0);
      } else if (style === 'full') {
        line(x, H, x, 0);
      } else {
        line(x, H, x, yTop - CROSS_ARM);
        line(x, yBot + CROSS_ARM, x, 0);
      }
    }
    if (style === 'cross') {
      for (let n = 1; n < rows; n++) {
        for (const y of [H - T - h * n - sepY * (n - 1), H - T - (h + sepY) * n]) {
          for (const x of [L + (w + sepX) * m, L + w + (w + sepX) * m]) {
            line(x, y - CROSS_ARM, x, y + CROSS_ARM);
          }
        }
      }
    }
  }
  const back = front.map((s) => ({ x1: W - s.x1, y1: s.y1, x2: W - s.x2, y2: s.y2 }));
  return { lineWidth: mmToPt(widthHundredthsMm / 100), segments: [...front, ...back] };
}
