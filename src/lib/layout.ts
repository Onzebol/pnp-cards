import type { Size } from './cardSize';
import type { FoldAxis, LayoutSettings } from './settings';
import { mmToPt } from './units';

/** Tamaños de página de iText en puntos. */
const A4: Size = { width: 595, height: 842 };
const A3: Size = { width: 842, height: 1191 };

export interface Grid {
  page: Size;
  columns: number;
  rows: number;
  perPage: number;
  /** Margen de la página en puntos. */
  margin: number;
}

/**
 * Posición del bloque de cartas, calculada con la carta de referencia (la primera del
 * documento), como en bgwPDF_DoWork.
 */
export interface Spacing {
  /** Borde izquierdo de la primera columna. */
  left: number;
  /** Distancia desde el borde superior de la página a la primera fila. */
  top: number;
  sepX: number;
  sepY: number;
}

export interface Placement {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageLayout {
  page: Size;
  placements: Placement[];
}

const rotate = (s: Size): Size => ({ width: s.height, height: s.width });

export function resolveGrid(settings: LayoutSettings): Grid {
  const margin = mmToPt(settings.marginMm);
  if (settings.mode === 'vertical9') {
    return { page: A4, columns: 3, rows: 3, perPage: 9, margin };
  }
  if (settings.mode === 'template' && settings.template) {
    const { pageMm, slots } = settings.template;
    const page = { width: mmToPt(pageMm.width), height: mmToPt(pageMm.height) };
    return {
      page,
      columns: Math.max(1, slots.length),
      rows: 1,
      perPage: Math.max(1, slots.length),
      margin,
    };
  }
  if (settings.mode === 'template') {
    // Sin plantilla elegida, como la distribución por defecto.
    return { page: A4, columns: 3, rows: 3, perPage: 9, margin };
  }
  if (settings.mode === 'horizontal8') {
    return { page: rotate(A4), columns: 4, rows: 2, perPage: 8, margin };
  }
  const base =
    settings.paper === 'A3'
      ? A3
      : settings.paper === 'custom'
        ? {
            width: mmToPt(settings.customPageMm.width),
            height: mmToPt(settings.customPageMm.height),
          }
        : A4;
  const columns = Math.max(1, Math.floor(settings.columns));
  const rows = Math.max(1, Math.floor(settings.rows));
  return {
    page: settings.landscape ? rotate(base) : base,
    columns,
    rows,
    perPage: columns * rows,
    margin,
  };
}

export function computeSpacing(settings: LayoutSettings, grid: Grid, ref: Size): Spacing {
  const { page, columns, rows, margin } = grid;
  if (settings.placement === 'together') {
    return {
      left: (page.width - ref.width * columns) / 2,
      top: (page.height - ref.height * rows) / 2,
      sepX: 0,
      sepY: 0,
    };
  }
  const innerWidth = page.width - 2 * margin;
  const innerHeight = page.height - 2 * margin;
  return {
    left: margin + (columns === 1 ? (innerWidth - ref.width) / 2 : 0),
    top: margin + (rows === 1 ? (innerHeight - ref.height) / 2 : 0),
    sepX: columns > 1 ? (innerWidth - ref.width * columns) / (columns - 1) : 0,
    sepY: rows > 1 ? (innerHeight - ref.height * rows) / (rows - 1) : 0,
  };
}

/** Si la página se rellena de derecha a izquierda. */
export function isMirrored(settings: LayoutSettings) {
  return settings.rightToLeft;
}

/**
 * Coloca en una página las cartas que le tocan. Cada carta usa su propio
 * tamaño; la separación sale de la carta de referencia del documento.
 */
export function layoutPage(
  settings: LayoutSettings,
  cards: Size[],
  reference: Size = cards[0],
): PageLayout {
  const grid = resolveGrid(settings);
  const { left, top, sepX, sepY } = computeSpacing(settings, grid, reference);
  const mirrored = isMirrored(settings);

  const placements = cards.slice(0, grid.perPage).map((card, i) => {
    const posX = i % grid.columns;
    const posY = Math.floor(i / grid.columns);
    const column = mirrored ? grid.columns - posX - 1 : posX;
    return {
      x: left + (card.width + sepX) * column,
      y: grid.page.height - top - card.height - (card.height + sepY) * posY,
      width: card.width,
      height: card.height,
    };
  });

  return { page: grid.page, placements };
}

/** Rejilla de la mitad de frentes con reversos para doblar (la otra mitad es su reflejo). */
export interface FoldGrid {
  page: Size;
  axis: FoldAxis;
  columns: number;
  rows: number;
  perPage: number;
  /** Margen exterior de la página en puntos. */
  margin: number;
  /** Hueco entre la línea de doblez y las cartas más cercanas, en puntos. */
  gap: number;
}

/**
 * Cuántas cartas caben en la mitad de frentes (sin pasar de la distribución elegida). Devuelve
 * null si en media página menos el margen y el hueco del doblez no cabe ninguna carta.
 */
export function resolveFoldGrid(settings: LayoutSettings, reference: Size): FoldGrid | null {
  const grid = resolveGrid(settings);
  const axis = settings.backs.foldAxis;
  const gap = mmToPt(Math.max(0, settings.backs.foldGapMm));
  const outer = settings.placement === 'together' ? 0 : grid.margin;
  if (axis === 'horizontal') {
    const availH = grid.page.height / 2 - outer - gap;
    const maxRows = availH >= 0 && reference.height > 0 ? Math.floor(availH / reference.height) : 0;
    const rows = Math.min(grid.rows, maxRows);
    if (rows <= 0) return null;
    return {
      page: grid.page,
      axis,
      columns: grid.columns,
      rows,
      perPage: grid.columns * rows,
      margin: grid.margin,
      gap,
    };
  }
  const availW = grid.page.width / 2 - outer - gap;
  const maxCols = availW >= 0 && reference.width > 0 ? Math.floor(availW / reference.width) : 0;
  const columns = Math.min(grid.columns, maxCols);
  if (columns <= 0) return null;
  return {
    page: grid.page,
    axis,
    columns,
    rows: grid.rows,
    perPage: columns * grid.rows,
    margin: grid.margin,
    gap,
  };
}

/**
 * Posición del bloque de frentes dentro de su mitad de la página: la fila o columna más cercana
 * a la línea de doblez queda exactamente a `fold.gap` de ella.
 */
export function computeFoldSpacing(settings: LayoutSettings, fold: FoldGrid, ref: Size): Spacing {
  const { page, axis, columns, rows, margin, gap } = fold;
  const together = settings.placement === 'together';
  if (axis === 'horizontal') {
    const innerW = page.width - 2 * margin;
    const left = together
      ? (page.width - ref.width * columns) / 2
      : margin + (columns === 1 ? (innerW - ref.width) / 2 : 0);
    const sepX = !together && columns > 1 ? (innerW - ref.width * columns) / (columns - 1) : 0;
    if (together || rows === 1) {
      return { left, top: page.height / 2 - gap - rows * ref.height, sepX, sepY: 0 };
    }
    const innerH = page.height / 2 - margin - gap;
    return { left, top: margin, sepX, sepY: (innerH - ref.height * rows) / (rows - 1) };
  }
  const innerH = page.height - 2 * margin;
  const top = together
    ? (page.height - ref.height * rows) / 2
    : margin + (rows === 1 ? (innerH - ref.height) / 2 : 0);
  const sepY = !together && rows > 1 ? (innerH - ref.height * rows) / (rows - 1) : 0;
  if (together || columns === 1) {
    return { left: page.width / 2 - gap - columns * ref.width, top, sepX: 0, sepY };
  }
  const innerW = page.width / 2 - margin - gap;
  return { left: margin, top, sepX: (innerW - ref.width * columns) / (columns - 1), sepY };
}

/** Coloca los frentes de una página para doblar en su mitad (arriba o izquierda). */
export function layoutFoldFronts(
  settings: LayoutSettings,
  fold: FoldGrid,
  cards: Size[],
  reference: Size = cards[0],
): Placement[] {
  const { left, top, sepX, sepY } = computeFoldSpacing(settings, fold, reference);
  const mirrored = isMirrored(settings);
  return cards.slice(0, fold.perPage).map((card, i) => {
    const posX = i % fold.columns;
    const posY = Math.floor(i / fold.columns);
    const column = mirrored ? fold.columns - posX - 1 : posX;
    return {
      x: left + (card.width + sepX) * column,
      y: fold.page.height - top - card.height - (card.height + sepY) * posY,
      width: card.width,
      height: card.height,
    };
  });
}

/** Línea central de doblez, de borde a borde de la página. */
export function foldLineSegment(page: Size, axis: FoldAxis) {
  return axis === 'horizontal'
    ? { x1: 0, y1: page.height / 2, x2: page.width, y2: page.height / 2 }
    : { x1: page.width / 2, y1: 0, x2: page.width / 2, y2: page.height };
}
