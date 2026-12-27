// @vitest-environment node
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { exportImagesToZip } from './exportImagesZip';

const fixture = (name: string) =>
  Uint8Array.from(readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url)));

describe('exportImagesToZip', () => {
  it('sin recorte mete los bytes originales tal cual, con progreso y sin recomprimir', async () => {
    const jpg = fixture('card.jpg');
    const png = fixture('card.png');
    const progress: [number, number][] = [];

    const zipBytes = await exportImagesToZip(
      [
        {
          blob: new Blob([jpg]),
          format: 'jpeg',
          crop: null,
          fileNames: ['001_dragon.jpg', '002_dragon.jpg'],
        },
        {
          blob: new Blob([png]),
          format: 'png',
          crop: null,
          fileNames: ['003_mago.png'],
        },
        {
          blob: new Blob([png]),
          format: 'png',
          crop: null,
          fileNames: ['__reverso.png'],
        },
      ],
      (done, total) => progress.push([done, total]),
    );

    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files)).toEqual([
      '001_dragon.jpg',
      '002_dragon.jpg',
      '003_mago.png',
      '__reverso.png',
    ]);
    expect(await zip.file('001_dragon.jpg')!.async('uint8array')).toEqual(jpg);
    expect(await zip.file('002_dragon.jpg')!.async('uint8array')).toEqual(jpg);
    expect(await zip.file('003_mago.png')!.async('uint8array')).toEqual(png);
    expect(progress).toEqual([
      [1, 4],
      [2, 4],
      [3, 4],
      [4, 4],
    ]);
  });
});
