/**
 * Devuelve el JPEG con su resolución en ppp en la cabecera JFIF (la que trae canvas no indica
 * unidades). Si no hay cabecera JFIF, se añade una al principio. No toca los datos de imagen.
 */
export function setJpegDpi(jpeg: Uint8Array, dpi: number): Uint8Array {
  const density = Math.max(1, Math.min(0xffff, Math.round(dpi)));
  const isJfif =
    jpeg[2] === 0xff &&
    jpeg[3] === 0xe0 &&
    String.fromCharCode(...jpeg.subarray(6, 11)) === 'JFIF\0';

  if (isJfif) {
    const out = jpeg.slice();
    const view = new DataView(out.buffer);
    // Tras «JFIF\0» y la versión (2 bytes): unidades (1 = ppp) y densidad X/Y.
    out[13] = 1;
    view.setUint16(14, density);
    view.setUint16(16, density);
    return out;
  }

  const app0 = new Uint8Array([
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x01,
    density >> 8,
    density & 0xff,
    density >> 8,
    density & 0xff,
    0x00,
    0x00,
  ]);
  const out = new Uint8Array(jpeg.length + app0.length);
  out.set(jpeg.subarray(0, 2));
  out.set(app0, 2);
  out.set(jpeg.subarray(2), 2 + app0.length);
  return out;
}

export interface JpegColorInfo {
  /** Canales del marcador SOF: 1 = gris, 3 = RGB, 4 = CMYK/YCCK, null si no es un JPEG válido. */
  channels: number | null;
  /** Si lleva el marcador APP14 «Adobe», que guarda los canales CMYK invertidos (0 = 100 % tinta). */
  adobeApp14: boolean;
}

const isSofMarker = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

/**
 * Lee el número de canales (SOF) y si el JPEG lleva la cabecera APP14 «Adobe». Sirve para saber
 * si un JPG CMYK viene invertido (convención de Adobe/Photoshop) o en orden directo de PDF.
 */
export function inspectJpegColor(bytes: Uint8Array): JpegColorInfo {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return { channels: null, adobeApp14: false };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let channels: number | null = null;
  let adobeApp14 = false;
  let pos = 2;
  while (pos + 2 <= bytes.length) {
    // Puede haber bytes 0xFF de relleno antes del marcador.
    if (bytes[pos] !== 0xff) break;
    while (pos + 1 < bytes.length && bytes[pos + 1] === 0xff) pos += 1;
    if (pos + 2 > bytes.length) break;
    const marker = bytes[pos + 1];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      pos += 2;
      continue;
    }
    if (pos + 4 > bytes.length) break;
    const length = view.getUint16(pos + 2);
    if (length < 2 || pos + 2 + length > bytes.length) break;
    const body = pos + 4;
    if (
      marker === 0xee &&
      length >= 14 &&
      String.fromCharCode(...bytes.subarray(body, body + 5)) === 'Adobe'
    ) {
      adobeApp14 = true;
    } else if (isSofMarker(marker) && length >= 8 && channels === null) {
      // Cuerpo de SOF: 1 byte precisión, 2 alto, 2 ancho, 1 número de canales.
      channels = bytes[body + 5];
    }
    pos += 2 + length;
  }
  return { channels, adobeApp14 };
}

/** true si es un JPEG de 4 canales (CMYK) sin cabecera APP14 de Adobe (no viene invertido). */
export function isNonAdobeCmykJpeg(bytes: Uint8Array): boolean {
  const { channels, adobeApp14 } = inspectJpegColor(bytes);
  return channels === 4 && !adobeApp14;
}
