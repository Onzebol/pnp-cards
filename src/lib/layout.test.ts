import { foldLineSegment, layoutFoldFronts, layoutPage, resolveFoldGrid } from './layout';
import { DEFAULT_SETTINGS, type FoldAxis, type LayoutSettings } from './settings';
import { mmToPt } from './units';

// Carta estándar de 63 × 88 mm.
const card = { width: mmToPt(63), height: mmToPt(88) };
const nine = Array.from({ length: 9 }, () => card);

function settings(over: Partial<LayoutSettings> = {}): LayoutSettings {
  return { ...DEFAULT_SETTINGS, ...over };
}

function xy(p: { x: number; y: number }) {
  return [Number(p.x.toFixed(3)), Number(p.y.toFixed(3))];
}

describe('layoutPage', () => {
  describe('vertical 3x3 en A4, separadas con margen de 8 mm', () => {
    const { page, placements } = layoutPage(settings(), nine);

    it('usa una página A4 vertical de 595 × 842 pt', () => {
      expect(page).toEqual({ width: 595, height: 842 });
    });

    it('coloca la primera carta en la esquina superior izquierda, dentro del margen', () => {
      expect(xy(placements[0])).toEqual([22.677, 569.874]);
    });

    it('reparte la separación sobrante entre las cartas', () => {
      expect(xy(placements[4])).toEqual([208.209, 296.276]);
      expect(xy(placements[8])).toEqual([393.74, 22.677]);
    });

    it('da a cada colocación el tamaño de su carta', () => {
      expect(placements[0].width).toBeCloseTo(card.width, 6);
      expect(placements[0].height).toBeCloseTo(card.height, 6);
    });
  });

  it('pegadas: centra el bloque de cartas en la página', () => {
    const { placements } = layoutPage(settings({ placement: 'together' }), nine);
    expect(xy(placements[0])).toEqual([29.626, 545.724]);
    expect(placements[1].x - placements[0].x).toBeCloseTo(card.width, 6);
  });

  it('de derecha a izquierda: la primera carta va en la última columna', () => {
    const { placements } = layoutPage(settings({ placement: 'together', rightToLeft: true }), nine);
    expect(xy(placements[0])).toEqual([386.791, 545.724]);
  });

  it('horizontal 4x2: A4 apaisado con 4 columnas y 2 filas', () => {
    const eight = nine.slice(0, 8);
    const { page, placements } = layoutPage(settings({ mode: 'horizontal8' }), eight);
    expect(page).toEqual({ width: 842, height: 595 });
    expect(xy(placements[7])).toEqual([640.74, 22.677]);
  });

  it('manual: A3 apaisado', () => {
    const { page } = layoutPage(settings({ mode: 'manual', paper: 'A3', landscape: true }), [card]);
    expect(page).toEqual({ width: 1191, height: 842 });
  });

  it('manual: página personalizada en mm', () => {
    const { page } = layoutPage(
      settings({ mode: 'manual', paper: 'custom', customPageMm: { width: 100, height: 150 } }),
      [card],
    );
    expect(page.width).toBeCloseTo(283.465, 3);
    expect(page.height).toBeCloseTo(425.197, 3);
  });

  it('manual 1x1: centra la carta dentro de los márgenes', () => {
    const { placements } = layoutPage(settings({ mode: 'manual', columns: 1, rows: 1 }), [card]);
    expect(xy(placements[0])).toEqual([208.209, 296.276]);
  });

  it('una página incompleta solo tiene las cartas que recibe', () => {
    expect(layoutPage(settings(), nine.slice(0, 4)).placements).toHaveLength(4);
  });

  it('la separación se calcula con la carta de referencia del documento', () => {
    const small = { width: card.width / 2, height: card.height / 2 };
    const { placements } = layoutPage(settings(), [small, small], card);
    // Misma separación que con cartas de 63 × 88 (6,949 pt), con el ancho de la carta pequeña.
    expect(placements[1].x - placements[0].x).toBeCloseTo(small.width + 6.949, 3);
  });
});

describe('reversos para doblar (resolveFoldGrid y layoutFoldFronts)', () => {
  const foldSettings = (
    foldAxis: FoldAxis,
    foldGapMm = 2,
    over: Partial<LayoutSettings> = {},
  ): LayoutSettings => ({
    ...DEFAULT_SETTINGS,
    backs: { ...DEFAULT_SETTINGS.backs, enabled: true, placement: 'fold', foldAxis, foldGapMm },
    ...over,
  });

  it('horizontal en A4 vertical (3 × 3): cabe 1 fila de 3 cartas por mitad', () => {
    // Media página = 421 pt; menos 8 mm (22,677) y 2 mm (5,669) = 392,654 pt.
    // Una carta de 88 mm (249,449 pt) cabe una vez.
    const s = foldSettings('horizontal', 2);
    const fold = resolveFoldGrid(s, card)!;
    expect(fold).toMatchObject({ axis: 'horizontal', columns: 3, rows: 1, perPage: 3 });
    const fronts = layoutFoldFronts(s, fold, [card, card, card], card);
    expect(fronts).toHaveLength(3);
    // El borde inferior de los frentes queda a 2 mm (5,669 pt) por encima de la línea (421 pt).
    expect(fronts[0].x).toBeCloseTo(mmToPt(8), 3);
    expect(fronts[0].y).toBeCloseTo(421 + mmToPt(2), 3);
    expect(fronts[2].x).toBeCloseTo(595 - mmToPt(8) - card.width, 3);
  });

  it('vertical en A4 apaisado (4 × 2): caben 2 columnas × 2 filas = 4 cartas por mitad', () => {
    // Media página = 421 pt; menos 8 mm y 2 mm = 392,654 pt. Dos cartas de 63 mm (357,165 pt) caben.
    const s = foldSettings('vertical', 2, { mode: 'horizontal8' });
    const fold = resolveFoldGrid(s, card)!;
    expect(fold).toMatchObject({ axis: 'vertical', columns: 2, rows: 2, perPage: 4 });
    const fronts = layoutFoldFronts(s, fold, [card, card, card, card], card);
    // Primera columna en el margen izquierdo (8 mm); segunda pegada al hueco de 2 mm antes del doblez.
    expect(fronts[0].x).toBeCloseTo(mmToPt(8), 3);
    expect(fronts[1].x + card.width).toBeCloseTo(421 - mmToPt(2), 3);
    expect(fronts[0].y).toBeCloseTo(595 - mmToPt(8) - card.height, 3);
    expect(fronts[2].y).toBeCloseTo(mmToPt(8), 3);
  });

  it('vertical en A4 vertical (3 × 3): cabe 1 columna de 3 cartas por mitad', () => {
    // Media página = 297,5 pt; menos 8 mm y 2 mm = 269,154 pt → 1 carta de 63 mm (178,583 pt).
    const s = foldSettings('vertical', 2);
    const fold = resolveFoldGrid(s, card)!;
    expect(fold).toMatchObject({ axis: 'vertical', columns: 1, rows: 3, perPage: 3 });
    const fronts = layoutFoldFronts(s, fold, [card, card, card], card);
    expect(fronts[0].x + card.width).toBeCloseTo(297.5 - mmToPt(2), 3);
  });

  it('con cartas pegadas, las filas/columnas se apilan junto al hueco del doblez', () => {
    const s = foldSettings('vertical', 2, { mode: 'horizontal8', placement: 'together' });
    const fold = resolveFoldGrid(s, card)!;
    const fronts = layoutFoldFronts(s, fold, [card, card, card, card], card);
    expect(fronts[1].x + card.width).toBeCloseTo(421 - mmToPt(2), 3);
    expect(fronts[1].x - fronts[0].x).toBeCloseTo(card.width, 6);
  });

  it('devuelve null si no cabe ninguna carta en media página', () => {
    // Carta de tarot (70 × 120 mm) en A4 apaisado (media altura 105 mm) con doblez horizontal.
    const tarot = { width: mmToPt(70), height: mmToPt(120) };
    const s = foldSettings('horizontal', 2, { mode: 'horizontal8' });
    expect(resolveFoldGrid(s, tarot)).toBeNull();
  });

  it('foldLineSegment cruza la página por el centro exacto', () => {
    expect(foldLineSegment({ width: 595, height: 842 }, 'horizontal')).toEqual({
      x1: 0,
      y1: 421,
      x2: 595,
      y2: 421,
    });
    expect(foldLineSegment({ width: 842, height: 595 }, 'vertical')).toEqual({
      x1: 421,
      y1: 0,
      x2: 421,
      y2: 595,
    });
  });
});
