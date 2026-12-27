/**
 * Número de copias indicado en el nombre del archivo con el sufijo " xN" justo antes de la
 * extensión ("Héroe x3.png" → 3), como hacía PDFCartas. null si no hay sufijo válido.
 */
export function parseCopies(fileName: string): number | null {
  const dot = fileName.lastIndexOf('.');
  const mark = fileName.lastIndexOf(' x');
  if (dot === -1 || mark === -1 || mark > dot) return null;
  const digits = fileName.slice(mark + 2, dot);
  if (!/^\d+$/.test(digits)) return null;
  const copies = Number(digits);
  return copies > 0 ? copies : null;
}

/** Quita de un nombre los caracteres que no valen en un nombre de archivo. */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]/g, '_').trim();

export type ExportCopiesMode = 'repeat' | 'suffix';

/** Quita la extensión y un posible sufijo « xN», y limpia los caracteres no válidos. */
export function exportBaseName(fileName: string, fallback = 'card'): string {
  const dot = fileName.lastIndexOf('.');
  let stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  if (parseCopies(fileName) !== null) {
    stem = stem.slice(0, stem.lastIndexOf(' x'));
  }
  const clean = safeFileName(stem);
  return clean || fallback;
}

const extensionOf = (format: 'jpeg' | 'png') => (format === 'jpeg' ? 'jpg' : 'png');

/** Nombre numerado para exportar en un zip: «001_dragon.jpg» o «001_dragon x3.jpg». */
export function exportCardFileName(
  index: number,
  total: number,
  name: string,
  format: 'jpeg' | 'png',
  copies?: number,
  fallback = 'card',
): string {
  const width = Math.max(3, String(Math.max(1, total)).length);
  const num = String(index).padStart(width, '0');
  const base = exportBaseName(name, fallback);
  const suffix = copies !== undefined && copies > 1 ? ` x${copies}` : '';
  return `${num}_${base}${suffix}.${extensionOf(format)}`;
}

export interface ExportPlanEntry {
  /** Índice de la carta en la lista original. */
  cardIndex: number;
  /** Nombre final del archivo dentro del ZIP. */
  fileName: string;
}

/**
 * Plan de archivos de cartas para exportar en un zip, en el orden de la lista:
 * ignora cartas en blanco, faltantes y con cero copias.
 */
export function planExportFiles(
  cards: {
    name: string;
    format: 'jpeg' | 'png';
    copies: number;
    blank: boolean;
    missing?: boolean;
  }[],
  copiesMode: ExportCopiesMode,
  fallback = 'card',
): ExportPlanEntry[] {
  const eligible = cards
    .map((card, cardIndex) => ({ card, cardIndex }))
    .filter(({ card }) => !card.blank && !card.missing && card.copies > 0);
  const total =
    copiesMode === 'repeat'
      ? eligible.reduce((n, { card }) => n + card.copies, 0)
      : eligible.length;
  const entries: ExportPlanEntry[] = [];
  let seq = 0;
  for (const { card, cardIndex } of eligible) {
    if (copiesMode === 'repeat') {
      for (let k = 0; k < card.copies; k++) {
        seq += 1;
        entries.push({
          cardIndex,
          fileName: exportCardFileName(seq, total, card.name, card.format, undefined, fallback),
        });
      }
    } else {
      seq += 1;
      entries.push({
        cardIndex,
        fileName: exportCardFileName(seq, total, card.name, card.format, card.copies, fallback),
      });
    }
  }
  return entries;
}

/** Garantiza que un nombre de archivo sea único dentro del ZIP (sin distinguir mayúsculas). */
export function uniqueFileName(fileName: string, used: Set<string>): string {
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '';
  let candidate = fileName;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) {
    candidate = `${stem} (${n})${ext}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}
