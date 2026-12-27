import type { Placement } from './layout';
import type { CropSettings } from './settings';
import { mmToPx } from './units';

export interface PxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ppp a los que se interpreta el tamaño del recorte en mm, como en PDFCartas. */
export const CROP_DPI = 300;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Parte central de la imagen con la forma `aspect` (ancho / alto): la que llena un hueco de esa
 * forma sin deformarse.
 */
export function coverCrop(image: { widthPx: number; heightPx: number }, aspect: number): PxRect {
  const { widthPx: W, heightPx: H } = image;
  const width = W / H > aspect ? Math.round(H * aspect) : W;
  const height = W / H > aspect ? H : Math.round(W / aspect);
  return { x: Math.round((W - width) / 2), y: Math.round((H - height) / 2), width, height };
}

/**
 * Rectángulo de recorte en píxeles (origen arriba a la izquierda). Un tamaño de 0 mm deja la
 * dimensión entera; si el recorte no cabe, se ajusta a la imagen y `clamped` es true.
 */
export function cropRect(
  image: { widthPx: number; heightPx: number },
  crop: CropSettings,
): PxRect & { clamped: boolean } {
  const { widthPx: W, heightPx: H } = image;
  const wantW = crop.widthMm > 0 ? mmToPx(crop.widthMm, CROP_DPI) : W;
  const wantH = crop.heightMm > 0 ? mmToPx(crop.heightMm, CROP_DPI) : H;
  const width = Math.min(wantW, W);
  const height = Math.min(wantH, H);

  const wantX = crop.centered ? Math.round((W - width) / 2) : crop.x;
  const wantY = crop.centered ? Math.round((H - height) / 2) : crop.y;
  const x = clamp(wantX, 0, W - width);
  const y = clamp(wantY, 0, H - height);

  const clamped = width !== wantW || height !== wantH || x !== wantX || y !== wantY;
  return { x, y, width, height, clamped };
}

/**
 * Dónde dibujar la imagen completa (en puntos PDF) para que el recorte ocupe exactamente el
 * hueco de la carta; lo que sobra se oculta con una máscara de recorte del tamaño del hueco.
 */
export function imageDrawRect(
  placement: Placement,
  crop: PxRect,
  image: { widthPx: number; heightPx: number },
): Placement {
  const sx = placement.width / crop.width;
  const sy = placement.height / crop.height;
  const below = image.heightPx - crop.y - crop.height;
  return {
    x: placement.x - crop.x * sx,
    y: placement.y - below * sy,
    width: image.widthPx * sx,
    height: image.heightPx * sy,
  };
}

/**
 * Zona de la carta dentro de una imagen que ya trae `bleedPt` puntos de margen de corte por cada
 * lado, sabiendo que la carta (sin ese margen) mide `cardSize` puntos en el marco de la imagen.
 */
export function sourceBleedCrop(
  image: { widthPx: number; heightPx: number },
  cardSize: { width: number; height: number },
  bleedPt: number,
): PxRect | null {
  if (bleedPt <= 0 || cardSize.width <= 0 || cardSize.height <= 0) return null;
  const mx = (image.widthPx * bleedPt) / (cardSize.width + 2 * bleedPt);
  const my = (image.heightPx * bleedPt) / (cardSize.height + 2 * bleedPt);
  return {
    x: mx,
    y: my,
    width: image.widthPx - 2 * mx,
    height: image.heightPx - 2 * my,
  };
}

/**
 * Recorte centrado de un reverso para un hueco de tamaño `cardSize` (en puntos). Si las imágenes
 * ya traen `bleedPt` puntos de margen de corte por cada lado, primero ajusta al tamaño total (con
 * el margen) y después descuenta ese margen de cada borde.
 */
export function backCrop(
  image: { widthPx: number; heightPx: number },
  cardSize: { width: number; height: number },
  bleedPt: number,
): PxRect {
  if (bleedPt <= 0) return coverCrop(image, cardSize.width / cardSize.height);
  const fullW = cardSize.width + 2 * bleedPt;
  const fullH = cardSize.height + 2 * bleedPt;
  const full = coverCrop(image, fullW / fullH);
  const mx = (full.width * bleedPt) / fullW;
  const my = (full.height * bleedPt) / fullH;
  return {
    x: full.x + mx,
    y: full.y + my,
    width: full.width - 2 * mx,
    height: full.height - 2 * my,
  };
}
