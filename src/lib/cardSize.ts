import type { Dpi } from './dpi';
import { activeSourceBleedMm, type LayoutSettings } from './settings';
import type { Rotation } from './template';
import { mmToPt } from './units';

export interface Size {
  width: number;
  height: number;
}

export interface ImageInfo {
  widthPx: number;
  heightPx: number;
  dpi: Dpi | null;
}

/**
 * Si la imagen (ya en el marco de su hueco) admite descontar el margen de corte que trae.
 * Forzando ancho y alto (o con plantilla) siempre cabe, porque ese tamaño es ya el de la carta sin
 * margen; en el resto, hace falta que la imagen mida más del doble del margen en ambos ejes.
 */
export function hasTrimmedBleed(image: ImageInfo, settings: LayoutSettings): boolean {
  const bleedPt = mmToPt(activeSourceBleedMm(settings));
  if (bleedPt <= 0) return false;
  if (settings.mode === 'template') return true;
  if (settings.forceWidth && settings.forceHeight) return true;
  if (settings.forceWidth) {
    const fullHeight =
      ((mmToPt(settings.cardWidthMm) + 2 * bleedPt) * image.heightPx) / image.widthPx;
    return fullHeight > 2 * bleedPt;
  }
  if (settings.forceHeight) {
    const fullWidth =
      ((mmToPt(settings.cardHeightMm) + 2 * bleedPt) * image.widthPx) / image.heightPx;
    return fullWidth > 2 * bleedPt;
  }
  const dpiX = image.dpi?.x ?? 72;
  const dpiY = image.dpi?.y ?? 72;
  return (image.widthPx * 72) / dpiX > 2 * bleedPt && (image.heightPx * 72) / dpiY > 2 * bleedPt;
}

/**
 * Tamaño de la carta en puntos: forzado en mm o según los ppp de la imagen (72 si no los tiene).
 * Si las imágenes ya traen margen de corte, el tamaño devuelto es el de la carta sin ese margen.
 */
export function cardSize(image: ImageInfo, settings: LayoutSettings): Size {
  const { widthPx, heightPx } = image;
  const bleedPt = mmToPt(activeSourceBleedMm(settings));
  if (settings.forceWidth && settings.forceHeight) {
    return { width: mmToPt(settings.cardWidthMm), height: mmToPt(settings.cardHeightMm) };
  }
  if (settings.forceWidth) {
    const width = mmToPt(settings.cardWidthMm);
    if (bleedPt > 0) {
      const fullHeight = ((width + 2 * bleedPt) * heightPx) / widthPx;
      if (fullHeight > 2 * bleedPt) return { width, height: fullHeight - 2 * bleedPt };
    }
    return { width, height: (width * heightPx) / widthPx };
  }
  if (settings.forceHeight) {
    const height = mmToPt(settings.cardHeightMm);
    if (bleedPt > 0) {
      const fullWidth = ((height + 2 * bleedPt) * widthPx) / heightPx;
      if (fullWidth > 2 * bleedPt) return { width: fullWidth - 2 * bleedPt, height };
    }
    return { width: (height * widthPx) / heightPx, height };
  }
  const dpiX = image.dpi?.x ?? 72;
  const dpiY = image.dpi?.y ?? 72;
  const fullWidth = (widthPx * 72) / dpiX;
  const fullHeight = (heightPx * 72) / dpiY;
  if (bleedPt > 0 && fullWidth > 2 * bleedPt && fullHeight > 2 * bleedPt) {
    return { width: fullWidth - 2 * bleedPt, height: fullHeight - 2 * bleedPt };
  }
  return { width: fullWidth, height: fullHeight };
}

/**
 * La imagen tal como se coloca en la página tras girarla: un cuarto de vuelta intercambia ancho y
 * alto (y los ppp de cada eje). Con ella se calcula el hueco de una carta girada.
 */
export function rotatedImage(image: ImageInfo, rotation: Rotation): ImageInfo {
  if (rotation !== 90 && rotation !== 270) return image;
  return {
    widthPx: image.heightPx,
    heightPx: image.widthPx,
    dpi: image.dpi && { x: image.dpi.y, y: image.dpi.x },
  };
}
