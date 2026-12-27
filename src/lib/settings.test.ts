import { activeSourceBleedMm, DEFAULT_SETTINGS, isFoldBacks, mergeSettings } from './settings';

describe('mergeSettings', () => {
  it('completa el relleno del margen de corte con «color» en configuraciones antiguas', () => {
    expect(mergeSettings({ bleed: { enabled: true, mm: 3, color: '#ffffff' } }).bleed).toEqual({
      enabled: true,
      mm: 3,
      color: '#ffffff',
      fill: 'color',
    });
    expect(mergeSettings(undefined).bleed).toEqual(DEFAULT_SETTINGS.bleed);
  });

  it('conserva el relleno guardado en el proyecto', () => {
    expect(
      mergeSettings({ bleed: { enabled: true, mm: 2, color: '#000000', fill: 'mirror' } }).bleed
        .fill,
    ).toBe('mirror');
  });

  it('completa el margen de corte que traen las imágenes en proyectos antiguos', () => {
    expect(mergeSettings(undefined).sourceBleed).toEqual({ enabled: false, mm: 3 });
    expect(mergeSettings({ sourceBleed: { enabled: true } }).sourceBleed).toEqual({
      enabled: true,
      mm: 3,
    });
    expect(mergeSettings({ sourceBleed: { enabled: true, mm: 2.5 } }).sourceBleed).toEqual({
      enabled: true,
      mm: 2.5,
    });
  });
});

describe('activeSourceBleedMm', () => {
  it('devuelve el margen cuando está activado y no hay recorte', () => {
    const on = { ...DEFAULT_SETTINGS, sourceBleed: { enabled: true, mm: 3 } };
    expect(activeSourceBleedMm(DEFAULT_SETTINGS)).toBe(0);
    expect(activeSourceBleedMm(on)).toBe(3);
    expect(activeSourceBleedMm({ ...on, crop: { ...DEFAULT_SETTINGS.crop, enabled: true } })).toBe(
      0,
    );
    expect(activeSourceBleedMm({ ...on, sourceBleed: { enabled: true, mm: -1 } })).toBe(0);
  });
});

describe('reversos para doblar en mergeSettings e isFoldBacks', () => {
  it('completa placement, foldAxis y foldGapMm en proyectos antiguos', () => {
    expect(mergeSettings({ backs: { enabled: true, flip: 'short' } }).backs).toEqual({
      enabled: true,
      flip: 'short',
      placement: 'duplex',
      foldAxis: 'horizontal',
      foldGapMm: 2,
    });
    expect(
      mergeSettings({
        backs: { enabled: true, placement: 'fold', foldAxis: 'vertical', foldGapMm: 3 },
      }).backs,
    ).toEqual({
      enabled: true,
      flip: 'long',
      placement: 'fold',
      foldAxis: 'vertical',
      foldGapMm: 3,
    });
  });

  it('isFoldBacks solo es true con reversos activados, modo doblar y sin plantilla', () => {
    const fold = {
      ...DEFAULT_SETTINGS,
      backs: { ...DEFAULT_SETTINGS.backs, enabled: true, placement: 'fold' as const },
    };
    expect(isFoldBacks(DEFAULT_SETTINGS)).toBe(false);
    expect(isFoldBacks(fold)).toBe(true);
    expect(isFoldBacks({ ...fold, mode: 'template' })).toBe(false);
    expect(isFoldBacks({ ...fold, backs: { ...fold.backs, enabled: false } })).toBe(false);
  });
});
