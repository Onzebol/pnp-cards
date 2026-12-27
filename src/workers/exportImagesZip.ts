import JSZip from 'jszip';
import { CROP_DPI, type PxRect } from '../lib/crop';
import { setJpegDpi } from '../lib/jpeg';
import { setPngDpi } from '../lib/png';

/** Calidad JPG al recodificar una imagen recortada (alta, para no perder detalle). */
const CROP_JPEG_QUALITY = 0.95;

export interface ExportImageItem {
  /** Bytes originales de la imagen. */
  blob: Blob;
  format: 'jpeg' | 'png';
  /** Zona a recortar en píxeles, o null para guardar los bytes originales sin recodificar. */
  crop: PxRect | null;
  /** Ppp que se graban si se recodifica; por defecto 300 (como el recorte). */
  dpi?: number;
  /** Nombres dentro del ZIP que llevan esta imagen (1, o varios si se repiten copias). */
  fileNames: string[];
}

export type ExportImagesInput = ExportImageItem[];

async function cropImage(
  blob: Blob,
  format: 'jpeg' | 'png',
  crop: PxRect,
  dpi: number,
): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(blob);
  try {
    const width = Math.max(1, Math.round(crop.width));
    const height = Math.max(1, Math.round(crop.height));
    const canvas = new OffscreenCanvas(width, height);
    canvas
      .getContext('2d')!
      .drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    const out = await canvas.convertToBlob({
      type: format === 'jpeg' ? 'image/jpeg' : 'image/png',
      quality: format === 'jpeg' ? CROP_JPEG_QUALITY : undefined,
    });
    const bytes = new Uint8Array(await out.arrayBuffer());
    return format === 'jpeg' ? setJpegDpi(bytes, dpi) : setPngDpi(bytes, dpi);
  } finally {
    bitmap.close();
  }
}

/**
 * Empaqueta las imágenes en un ZIP sin volver a comprimir (JPG y PNG ya lo están). Sin recorte
 * copia los bytes originales tal cual; con recorte recodifica cada imagen una sola vez aunque se
 * repita en varias copias.
 */
export async function exportImagesToZip(
  items: ExportImagesInput,
  onProgress: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const total = items.reduce((n, item) => n + item.fileNames.length, 0);
  let done = 0;

  for (const item of items) {
    if (item.fileNames.length === 0) continue;
    const bytes = item.crop
      ? await cropImage(item.blob, item.format, item.crop, item.dpi ?? CROP_DPI)
      : new Uint8Array(await item.blob.arrayBuffer());
    for (const fileName of item.fileNames) {
      zip.file(fileName, bytes, { compression: 'STORE' });
      onProgress(++done, total);
    }
  }

  return zip.generateAsync({ type: 'uint8array' });
}
