import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadBlob } from '../../components/download';
import { formatSize } from '../../components/formatSize';
import { Checkbox, RadioGroup } from '../../components/form/Fields';
import { useModalDialog } from '../../components/useModalDialog';
import { cropRect, CROP_DPI } from '../../lib/crop';
import {
  exportBaseName,
  planExportFiles,
  safeFileName,
  uniqueFileName,
  type ExportCopiesMode,
} from '../../lib/filename';
import {
  printableBack,
  printableCards,
  useCardsStore,
  type CardImage,
} from '../../store/cardsStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { ExportImageItem } from '../../workers/exportImagesZip';
import { exportImages as defaultExportImages, type ExportImages } from '../../workers/pdfClient';
import styles from './ExportImagesDialog.module.css';

type Status =
  | { kind: 'idle' }
  | { kind: 'running'; done: number; total: number }
  | { kind: 'ready'; blob: Blob; fileName: string; files: number }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

const extOf = (format: 'jpeg' | 'png') => (format === 'jpeg' ? 'jpg' : 'png');

export function ExportImagesDialog({
  open,
  onClose,
  exportImages = defaultExportImages,
}: {
  open: boolean;
  onClose: () => void;
  exportImages?: ExportImages;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const dialogRef = useModalDialog(open);
  const allCards = useCardsStore((s) => s.cards);
  const projectName = useCardsStore((s) => s.name);
  const commonBack = printableBack(useCardsStore((s) => s.back));
  const allBacks = useCardsStore((s) => s.backs);
  const cropSettings = useSettingsStore((s) => s.settings.crop);

  const [copiesMode, setCopiesMode] = useState<ExportCopiesMode>('repeat');
  const [applyCrop, setApplyCrop] = useState(true);
  const [includeBacks, setIncludeBacks] = useState(true);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  const cards = useMemo(
    () =>
      printableCards(allCards).filter(
        (c): c is CardImage & { blob: Blob } => c.blob !== null && c.copies > 0,
      ),
    [allCards],
  );
  const ownBacks = useMemo(
    () => allBacks.filter((b): b is typeof b & { blob: Blob } => b.blob !== null && !b.missing),
    [allBacks],
  );
  const backsCount = (commonBack ? 1 : 0) + ownBacks.length;
  const effectiveCrop = cropSettings.enabled && applyCrop;

  const planned = useMemo(() => {
    const entries = planExportFiles(
      cards.map((c) => ({ ...c, blank: false })),
      copiesMode,
      t('exportImages.fallbackCard'),
    );
    const byCard = new Map<number, string[]>();
    for (const entry of entries) {
      const list = byCard.get(entry.cardIndex);
      if (list) list.push(entry.fileName);
      else byCard.set(entry.cardIndex, [entry.fileName]);
    }
    const used = new Set(entries.map((e) => e.fileName.toLowerCase()));
    const items: ExportImageItem[] = [];
    for (const [cardIndex, fileNames] of byCard) {
      const card = cards[cardIndex];
      const crop = effectiveCrop ? cropRect(card, cropSettings) : null;
      items.push({
        blob: card.blob,
        format: card.format,
        crop: crop ? { x: crop.x, y: crop.y, width: crop.width, height: crop.height } : null,
        dpi: CROP_DPI,
        fileNames,
      });
    }
    let exportedBacks = 0;
    if (includeBacks) {
      if (commonBack) {
        const name = uniqueFileName(
          t('exportImages.commonBackFile', { ext: extOf(commonBack.format) }),
          used,
        );
        items.push({
          blob: commonBack.blob,
          format: commonBack.format,
          crop: null,
          fileNames: [name],
        });
        exportedBacks += 1;
      }
      for (const own of ownBacks) {
        const base = exportBaseName(own.name, t('exportImages.fallbackBack'));
        const name = uniqueFileName(`${base}.${extOf(own.format)}`, used);
        items.push({
          blob: own.blob,
          format: own.format,
          crop: null,
          fileNames: [name],
        });
        exportedBacks += 1;
      }
    }
    return {
      items,
      cardFiles: entries.length,
      exportedBacks,
      totalFiles: entries.length + exportedBacks,
    };
  }, [cards, copiesMode, effectiveCrop, cropSettings, includeBacks, commonBack, ownBacks, t]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open]);

  function handleClose() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus({ kind: 'idle' });
    onClose();
  }

  async function runExport() {
    if (planned.totalFiles === 0) return;
    const trimmed = projectName.trim();
    const fileName = trimmed ? `${safeFileName(trimmed)}.zip` : t('exportImages.fileName');
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus({ kind: 'running', done: 0, total: planned.totalFiles });

    try {
      const zipBytes = await exportImages(planned.items, {
        signal: controller.signal,
        onProgress: (done, total) => setStatus({ kind: 'running', done, total }),
      });
      const blob = new Blob([zipBytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
      downloadBlob(blob, fileName);
      setStatus({ kind: 'ready', blob, fileName, files: planned.totalFiles });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatus({ kind: 'cancelled' });
      } else {
        setStatus({
          kind: 'error',
          message: t('exportImages.error', {
            message: err instanceof Error ? err.message : String(err),
          }),
        });
      }
    } finally {
      abortRef.current = null;
    }
  }

  const running = status.kind === 'running';

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      onClose={handleClose}
      aria-labelledby={titleId}
    >
      <div className={styles.header}>
        <h2 id={titleId}>{t('exportImages.title')}</h2>
        <button type="button" className={styles.close} onClick={handleClose}>
          {t('exportImages.close')}
        </button>
      </div>

      <div className={styles.body}>
        <RadioGroup<ExportCopiesMode>
          legend={t('exportImages.copies')}
          value={copiesMode}
          onChange={setCopiesMode}
          options={[
            { value: 'repeat', label: t('exportImages.copiesRepeat'), disabled: running },
            { value: 'suffix', label: t('exportImages.copiesSuffix'), disabled: running },
          ]}
        />

        {cropSettings.enabled ? (
          <Checkbox
            label={t('exportImages.applyCrop')}
            hint={t('exportImages.applyCropHint')}
            checked={applyCrop}
            disabled={running}
            onChange={setApplyCrop}
          />
        ) : (
          <p className={styles.hint}>{t('exportImages.originalHint')}</p>
        )}

        {backsCount > 0 ? (
          <Checkbox
            label={t('exportImages.includeBacks', { count: backsCount })}
            checked={includeBacks}
            disabled={running}
            onChange={setIncludeBacks}
          />
        ) : null}

        <p className={styles.summary}>
          {planned.exportedBacks > 0
            ? t('exportImages.summaryWithBacks', {
                cards: t('exportImages.imageCount', { count: planned.cardFiles }),
                backs: t('exportImages.backCount', { count: planned.exportedBacks }),
              })
            : t('exportImages.summary', {
                cards: t('exportImages.imageCount', { count: planned.cardFiles }),
              })}
        </p>

        <div aria-live="polite" className={styles.status}>
          {status.kind === 'running' ? (
            <>
              <progress max={status.total} value={status.done} className={styles.progress} />
              <span>{t('exportImages.progress', { done: status.done, total: status.total })}</span>
            </>
          ) : null}
          {status.kind === 'ready' ? (
            <>
              <span>
                {t('exportImages.ready', {
                  count: status.files,
                  size: formatSize(status.blob.size, i18n.resolvedLanguage),
                })}
              </span>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => downloadBlob(status.blob, status.fileName)}
              >
                {t('cards.downloadAgain')}
              </button>
            </>
          ) : null}
          {status.kind === 'cancelled' ? <span>{t('exportImages.cancelled')}</span> : null}
          {status.kind === 'error' ? (
            <span role="alert" className={styles.error}>
              {status.message}
            </span>
          ) : null}
        </div>
      </div>

      <div className={styles.footer}>
        {running ? (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => abortRef.current?.abort()}
          >
            {t('cards.cancel')}
          </button>
        ) : (
          <button
            type="button"
            className={styles.primary}
            disabled={planned.totalFiles === 0}
            onClick={() => void runExport()}
          >
            {t('exportImages.download')}
          </button>
        )}
      </div>
    </dialog>
  );
}
