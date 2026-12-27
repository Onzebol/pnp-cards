import { cardSize, rotatedImage } from './cardSize';
import { DEFAULT_SETTINGS, type LayoutSettings } from './settings';

const image = { widthPx: 744, heightPx: 1039 };

function settings(over: Partial<LayoutSettings>): LayoutSettings {
  return { ...DEFAULT_SETTINGS, ...over };
}

describe('cardSize', () => {
  it('a 300 ppp escala al 24 % como el original (72/300)', () => {
    const size = cardSize({ ...image, dpi: { x: 300, y: 300 } }, DEFAULT_SETTINGS);
    expect(size.width).toBeCloseTo(178.56, 4);
    expect(size.height).toBeCloseTo(249.36, 4);
  });

  it('usa los ppp reales de la imagen', () => {
    const size = cardSize({ ...image, dpi: { x: 150, y: 150 } }, DEFAULT_SETTINGS);
    expect(size.width).toBeCloseTo(357.12, 4);
    expect(size.height).toBeCloseTo(498.72, 4);
  });

  it('sin ppp en los metadatos usa 1 px = 1 pt (72 ppp), como el original', () => {
    expect(cardSize({ ...image, dpi: null }, DEFAULT_SETTINGS)).toEqual({
      width: 744,
      height: 1039,
    });
  });

  it('fuerza ancho y alto en mm', () => {
    const size = cardSize(
      { ...image, dpi: null },
      settings({ forceWidth: true, forceHeight: true, cardWidthMm: 63, cardHeightMm: 88 }),
    );
    expect(size.width).toBeCloseTo(178.5827, 3);
    expect(size.height).toBeCloseTo(249.4488, 3);
  });

  it('forzando solo el ancho conserva la proporción', () => {
    const size = cardSize({ ...image, dpi: null }, settings({ forceWidth: true, cardWidthMm: 63 }));
    expect(size.width).toBeCloseTo(178.5827, 3);
    expect(size.height).toBeCloseTo(249.3917, 3);
  });

  it('forzando solo el alto conserva la proporción', () => {
    const size = cardSize(
      { ...image, dpi: { x: 300, y: 300 } },
      settings({ forceHeight: true, cardHeightMm: 88 }),
    );
    expect(size.width).toBeCloseTo(178.6236, 3);
    expect(size.height).toBeCloseTo(249.4488, 3);
  });

  describe('con margen de corte ya incluido en la imagen', () => {
    // 69 × 94 mm exactos a 254 ppp (10 px/mm): 690 × 940 px → con 3 mm de margen por lado, 63 × 88 mm.
    const withBleed = { widthPx: 690, heightPx: 940, dpi: { x: 254, y: 254 } };
    const sourceBleed = { enabled: true, mm: 3 };

    it('sin forzar, resta el doble del margen al tamaño físico de la imagen', () => {
      const size = cardSize(withBleed, settings({ sourceBleed }));
      // 63 mm = 63 · 72 / 25,4 = 178,5827 pt; 88 mm = 88 · 72 / 25,4 = 249,4488 pt.
      expect(size.width).toBeCloseTo(178.5827, 3);
      expect(size.height).toBeCloseTo(249.4488, 3);
    });

    it('forzando ancho y alto, ese tamaño es ya el de la carta sin margen', () => {
      const size = cardSize(
        { widthPx: 690, heightPx: 940, dpi: null },
        settings({
          sourceBleed,
          forceWidth: true,
          forceHeight: true,
          cardWidthMm: 63,
          cardHeightMm: 88,
        }),
      );
      expect(size.width).toBeCloseTo(178.5827, 3);
      expect(size.height).toBeCloseTo(249.4488, 3);
    });

    it('forzando solo el ancho o solo el alto, conserva la proporción de la imagen entera con margen', () => {
      // Ancho total 63 + 6 = 69 mm → alto total 69 · 940 / 690 = 94 mm → carta 88 mm.
      const byWidth = cardSize(
        { widthPx: 690, heightPx: 940, dpi: null },
        settings({ sourceBleed, forceWidth: true, cardWidthMm: 63 }),
      );
      expect(byWidth.width).toBeCloseTo(178.5827, 3);
      expect(byWidth.height).toBeCloseTo(249.4488, 3);

      const byHeight = cardSize(
        { widthPx: 690, heightPx: 940, dpi: null },
        settings({ sourceBleed, forceHeight: true, cardHeightMm: 88 }),
      );
      expect(byHeight.width).toBeCloseTo(178.5827, 3);
      expect(byHeight.height).toBeCloseTo(249.4488, 3);
    });

    it('con el recorte activado no descuenta el margen', () => {
      const size = cardSize(
        withBleed,
        settings({ sourceBleed, crop: { ...DEFAULT_SETTINGS.crop, enabled: true } }),
      );
      // 69 mm = 195,5906 pt; 94 mm = 266,4567 pt.
      expect(size.width).toBeCloseTo(195.5906, 3);
      expect(size.height).toBeCloseTo(266.4567, 3);
    });

    it('si la imagen no llega al doble del margen, no la deja en cero ni negativa', () => {
      // 4 × 4 mm a 254 ppp (40 × 40 px) con 3 mm de margen: 2 × 3 = 6 mm > 4 mm.
      const tiny = { widthPx: 40, heightPx: 40, dpi: { x: 254, y: 254 } };
      const size = cardSize(tiny, settings({ sourceBleed }));
      expect(size.width).toBeCloseTo((4 * 72) / 25.4, 4);
      expect(size.height).toBeCloseTo((4 * 72) / 25.4, 4);
    });
  });
});

describe('rotatedImage', () => {
  it('un cuarto de vuelta intercambia ancho y alto, y sus ppp', () => {
    const turned = rotatedImage({ ...image, dpi: { x: 300, y: 150 } }, 90);
    expect(turned).toEqual({ widthPx: 1039, heightPx: 744, dpi: { x: 150, y: 300 } });
    expect(rotatedImage({ ...image, dpi: null }, 270)).toEqual({
      widthPx: 1039,
      heightPx: 744,
      dpi: null,
    });
  });

  it('media vuelta o ninguna deja la imagen como está', () => {
    expect(rotatedImage({ ...image, dpi: null }, 180)).toEqual({ ...image, dpi: null });
    expect(rotatedImage({ ...image, dpi: null }, 0)).toEqual({ ...image, dpi: null });
  });
});
