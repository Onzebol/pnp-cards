import { backCrop, cropRect, imageDrawRect, sourceBleedCrop } from './crop';
import { DEFAULT_SETTINGS, type CropSettings } from './settings';
import { mmToPt } from './units';

const image = { widthPx: 822, heightPx: 1122 };

function crop(over: Partial<CropSettings>): CropSettings {
  return { ...DEFAULT_SETTINGS.crop, enabled: true, widthMm: 63, heightMm: 88, ...over };
}

describe('cropRect', () => {
  it('convierte el tamaño en mm a píxeles a 300 ppp y lo centra en la imagen', () => {
    expect(cropRect(image, crop({ centered: true }))).toEqual({
      x: 39,
      y: 42,
      width: 744,
      height: 1039,
      clamped: false,
    });
  });

  it('usa la posición X/Y indicada si no está centrado', () => {
    expect(cropRect(image, crop({ centered: false, x: 10, y: 20 }))).toMatchObject({
      x: 10,
      y: 20,
      clamped: false,
    });
  });

  it('un tamaño de 0 mm deja esa dimensión entera', () => {
    expect(cropRect(image, crop({ widthMm: 0, centered: true }))).toMatchObject({
      x: 0,
      width: 822,
      height: 1039,
    });
  });

  it('ajusta al borde un recorte mayor que la imagen y lo indica', () => {
    expect(cropRect(image, crop({ widthMm: 100, heightMm: 50 }))).toEqual({
      x: 0,
      y: 266,
      width: 822,
      height: 591,
      clamped: true,
    });
  });

  it('mete dentro de la imagen un recorte que se sale por la posición', () => {
    expect(cropRect(image, crop({ centered: false, x: 200, y: 500 }))).toEqual({
      x: 78,
      y: 83,
      width: 744,
      height: 1039,
      clamped: true,
    });
  });
});

describe('imageDrawRect', () => {
  it('coloca la imagen completa para que el recorte ocupe exactamente el hueco de la carta', () => {
    const placement = { x: 100, y: 200, width: 178.56, height: 249.36 };
    const rect = imageDrawRect(placement, { x: 39, y: 42, width: 744, height: 1039 }, image);
    expect(rect.x).toBeCloseTo(90.64, 6);
    // y del PDF crece hacia arriba: debajo del recorte quedan 1122 − 42 − 1039 = 41 px.
    expect(rect.y).toBeCloseTo(190.16, 6);
    expect(rect.width).toBeCloseTo(197.28, 6);
    expect(rect.height).toBeCloseTo(269.28, 6);
  });
});

describe('sourceBleedCrop', () => {
  it('descuenta la parte de la imagen que corresponde al margen de corte', () => {
    // 690 × 940 px = 69 × 94 mm con 3 mm de margen por lado → 30 px por borde, carta de 630 × 880 px.
    const crop = sourceBleedCrop(
      { widthPx: 690, heightPx: 940 },
      { width: mmToPt(63), height: mmToPt(88) },
      mmToPt(3),
    )!;
    expect(crop.x).toBeCloseTo(30, 6);
    expect(crop.y).toBeCloseTo(30, 6);
    expect(crop.width).toBeCloseTo(630, 6);
    expect(crop.height).toBeCloseTo(880, 6);

    // Al colocar la carta en su hueco, la imagen entera sobresale exactamente 3 mm por cada lado.
    const placement = { x: 100, y: 200, width: mmToPt(63), height: mmToPt(88) };
    const drawn = imageDrawRect(placement, crop, { widthPx: 690, heightPx: 940 });
    expect(drawn.x).toBeCloseTo(100 - mmToPt(3), 6);
    expect(drawn.y).toBeCloseTo(200 - mmToPt(3), 6);
    expect(drawn.width).toBeCloseTo(mmToPt(69), 6);
    expect(drawn.height).toBeCloseTo(mmToPt(94), 6);
  });

  it('sin margen devuelve null', () => {
    expect(
      sourceBleedCrop({ widthPx: 690, heightPx: 940 }, { width: 100, height: 150 }, 0),
    ).toBeNull();
  });
});

describe('backCrop', () => {
  it('con margen en las imágenes, ajusta a la forma total y luego descuenta el margen', () => {
    // Reverso exacto de 69 × 94 mm (690 × 940 px) para una carta de 63 × 88 mm con 3 mm de margen.
    const crop = backCrop(
      { widthPx: 690, heightPx: 940 },
      { width: mmToPt(63), height: mmToPt(88) },
      mmToPt(3),
    );
    expect(crop.x).toBeCloseTo(30, 6);
    expect(crop.y).toBeCloseTo(30, 6);
    expect(crop.width).toBeCloseTo(630, 6);
    expect(crop.height).toBeCloseTo(880, 6);
  });

  it('si el reverso tiene otra proporción, primero recorta centrado a la forma con margen', () => {
    // Cuadrado de 940 × 940 px para 63 × 88 mm + 3 mm (forma total 69 : 94 → 690 × 940 en x = 125).
    const crop = backCrop(
      { widthPx: 940, heightPx: 940 },
      { width: mmToPt(63), height: mmToPt(88) },
      mmToPt(3),
    );
    expect(crop.x).toBeCloseTo(155, 6);
    expect(crop.y).toBeCloseTo(30, 6);
    expect(crop.width).toBeCloseTo(630, 6);
    expect(crop.height).toBeCloseTo(880, 6);
  });
});
