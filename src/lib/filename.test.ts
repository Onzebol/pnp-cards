import {
  exportBaseName,
  exportCardFileName,
  parseCopies,
  planExportFiles,
  uniqueFileName,
} from './filename';

describe('parseCopies', () => {
  it('lee el número de copias del sufijo " xN" antes de la extensión', () => {
    expect(parseCopies('Héroe x3.png')).toBe(3);
    expect(parseCopies('carta 01 x12.jpg')).toBe(12);
  });

  it('devuelve null si no hay sufijo o no es un número', () => {
    expect(parseCopies('carta.png')).toBeNull();
    expect(parseCopies('carta xa.png')).toBeNull();
    expect(parseCopies('box x2 back.png')).toBeNull();
  });

  it('ignora el sufijo si no hay extensión o si es cero', () => {
    expect(parseCopies('carta x3')).toBeNull();
    expect(parseCopies('carta x0.png')).toBeNull();
  });
});

describe('exportBaseName y exportCardFileName', () => {
  it('limpia caracteres no válidos y quita extensión y sufijo " xN" previo', () => {
    expect(exportBaseName('dragón x3.jpg')).toBe('dragón');
    expect(exportBaseName('mago: oscuro/fuego?.PNG')).toBe('mago_ oscuro_fuego_');
    expect(exportBaseName('   .png', 'carta')).toBe('carta');
  });

  it('numera con ceros a la izquierda según el total (mínimo 3 cifras)', () => {
    expect(exportCardFileName(1, 5, 'dragon.jpg', 'jpeg')).toBe('001_dragon.jpg');
    expect(exportCardFileName(12, 50, 'mago.png', 'png')).toBe('012_mago.png');
    expect(exportCardFileName(7, 1200, 'elfo.jpg', 'jpeg')).toBe('0007_elfo.jpg');
  });

  it('añade " xN" cuando hay más de una copia y hace ida y vuelta con parseCopies', () => {
    const single = exportCardFileName(1, 2, 'dragon x3.jpg', 'jpeg', 1);
    const multi = exportCardFileName(2, 2, 'dragon x2.jpg', 'jpeg', 4);
    expect(single).toBe('001_dragon.jpg');
    expect(parseCopies(single)).toBeNull();
    expect(multi).toBe('002_dragon x4.jpg');
    expect(parseCopies(multi)).toBe(4);
  });
});

describe('planExportFiles', () => {
  const cards = [
    { name: 'dragon x2.jpg', format: 'jpeg' as const, copies: 3, blank: false },
    { name: '', format: 'png' as const, copies: 2, blank: true },
    { name: 'perdida.png', format: 'png' as const, copies: 1, blank: false, missing: true },
    { name: 'cero.png', format: 'png' as const, copies: 0, blank: false },
    { name: 'mago:azul.png', format: 'png' as const, copies: 1, blank: false },
  ];

  it('modo repeat: repite cada imagen tantas veces como copias y omite en blanco, faltantes y 0 copias', () => {
    expect(planExportFiles(cards, 'repeat')).toEqual([
      { cardIndex: 0, fileName: '001_dragon.jpg' },
      { cardIndex: 0, fileName: '002_dragon.jpg' },
      { cardIndex: 0, fileName: '003_dragon.jpg' },
      { cardIndex: 4, fileName: '004_mago_azul.png' },
    ]);
  });

  it('modo suffix: indica las copias en el nombre con " xN" y conserva el orden', () => {
    expect(planExportFiles(cards, 'suffix')).toEqual([
      { cardIndex: 0, fileName: '001_dragon x3.jpg' },
      { cardIndex: 4, fileName: '002_mago_azul.png' },
    ]);
  });
});

describe('uniqueFileName', () => {
  it('evita colisiones ignorando mayúsculas y conserva la extensión', () => {
    const used = new Set<string>();
    expect(uniqueFileName('reverso.jpg', used)).toBe('reverso.jpg');
    expect(uniqueFileName('Reverso.jpg', used)).toBe('Reverso (2).jpg');
    expect(uniqueFileName('reverso.jpg', used)).toBe('reverso (3).jpg');
  });
});
