import { activeSourceBleedMm, DEFAULT_SETTINGS, mergeSettings } from './settings';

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
