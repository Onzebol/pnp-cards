import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { confirmAction } from '../../components/confirmAction';
import type { FolderFile } from '../../lib/imageMatch';
import { pickFolder as defaultPickFolder, type PickedFolder } from '../../project/folder';
import { track } from '../../analytics/track';
import { isProjectFile } from '../../project/useProjectActions';
import { totalCards, useCardsStore, type PairingResult } from '../../store/cardsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useUiStore } from '../../store/uiStore';
import { IMAGE_ACCEPT } from '../../lib/imageFormat';
import { CardTile } from './CardTile';
import { OwnBacks } from './OwnBacks';
import { SelectionBar } from './SelectionBar';
import { setBacksEnabled } from './backsToggle';
import { autoRotatedOf, rotationsOf } from './rotations';
import { loadImages as defaultLoadImages, looseFiles, type LoadResult } from './loadImages';
import styles from './CardTray.module.css';

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

/** Si el foco está en un campo de texto, para que Ctrl+A y Esc no interfieran con la escritura. */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  if (target.tagName === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return type !== 'checkbox' && type !== 'radio' && type !== 'button' && type !== 'submit';
  }
  return false;
}

/** Aviso de lo emparejado por nombre: los reversos propios, el común y si se han activado. */
function pairingText(t: TFunction, paired: PairingResult, enabledBacks: boolean) {
  const parts: string[] = [];
  if (paired.backs > 0) {
    parts.push(
      t('cards.paired', {
        count: paired.backs,
        name: paired.first,
        cards: t('cards.pairedCards', { count: paired.cards }),
      }),
    );
  }
  if (paired.common) parts.push(t('cards.pairedCommon', { name: paired.common }));
  if (enabledBacks) parts.push(t('cards.pairedEnabled'));
  return parts.join(' ');
}

export function CardTray({
  loadImages = defaultLoadImages,
  pickFolder = defaultPickFolder,
  onProjectFile,
}: {
  loadImages?: (entries: FolderFile[]) => Promise<LoadResult>;
  pickFolder?: () => Promise<PickedFolder | null>;
  /** Se llama si entre los archivos soltados hay un proyecto (.pnpcards o .bsk). */
  onProjectFile?: (file: File) => void;
}) {
  const { t } = useTranslation();
  const cards = useCardsStore((s) => s.cards);
  const settings = useSettingsStore((s) => s.settings);
  // Giro con el que sale cada carta, y si se lo da el giro automático.
  const rotations = useMemo(() => rotationsOf(settings, cards), [settings, cards]);
  const autoRotated = useMemo(() => autoRotatedOf(settings, cards), [settings, cards]);
  const lastRemoved = useCardsStore((s) => s.lastRemoved);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCards = useMemo(
    () => cards.filter((c) => selectedSet.has(c.id)),
    [cards, selectedSet],
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const multiDragging =
    draggingId !== null && selectedSet.has(draggingId) && selectedCards.length > 1;
  const missingCount = cards.filter((c) => c.missing).length;
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [heicOffline, setHeicOffline] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [notice, setNotice] = useState('');
  // Aviso del último emparejamiento de reversos por nombre (mientras se pueda deshacer).
  const lastPairing = useCardsStore((s) => s.lastPairing);
  const [pairing, setPairing] = useState<{ text: string; enabledBacks: boolean } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function add(entries: FolderFile[]) {
    if (entries.length === 0) return;
    setLoading(entries.length);
    setFailed([]);
    setHeicOffline(false);
    setNotice('');
    try {
      const result = await loadImages(entries);
      const paired = useCardsStore.getState().addImagesPairingBacks(result.images);
      if (paired) {
        // Si se han encontrado reversos, los reversos se activan: si no, no se verían.
        const enabledBacks = !useSettingsStore.getState().settings.backs.enabled;
        if (enabledBacks) setBacksEnabled(true);
        setPairing({ text: pairingText(t, paired, enabledBacks), enabledBacks });
      }
      setFailed(result.failed);
      setHeicOffline(!!result.heicOffline);
    } finally {
      setLoading(0);
    }
  }

  async function addFolder() {
    const picked = await pickFolder().catch(() => null);
    if (!picked) return;
    // La carpeta añadida pasa a ser la del proyecto: es la que se pedirá al reabrirlo.
    useCardsStore.getState().setFolder(picked.folder);
    track({ name: 'carpeta-añadida' });
    await add(picked.files);
  }

  // Atajos de selección: Ctrl+A selecciona todas las cartas; Esc quita la selección.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextField(e.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
        const list = useCardsStore.getState().cards;
        if (list.length === 0) return;
        e.preventDefault();
        useUiStore.getState().selectAll(list.map((c) => c.id));
      } else if (e.key === 'Escape' && useUiStore.getState().selectedIds.length > 0) {
        useUiStore.getState().clearSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelect = useCallback((id: string, range: boolean) => {
    const ui = useUiStore.getState();
    if (range) {
      ui.selectRange(
        id,
        useCardsStore.getState().cards.map((c) => c.id),
      );
    } else {
      ui.toggleSelect(id);
    }
  }, []);

  function onDragStart({ active }: DragStartEvent) {
    setDraggingId(String(active.id));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setDraggingId(null);
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const picked = useUiStore.getState().selectedIds;
    if (picked.includes(activeId) && picked.length > 1) {
      useCardsStore.getState().moveMany(picked, overId, activeId);
    } else {
      useCardsStore.getState().move(activeId, overId);
    }
  }

  const total = totalCards(cards);

  return (
    <section
      className={styles.tray}
      data-dropping={dropping || undefined}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDropping(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDropping(false);
        const files = [...e.dataTransfer.files];
        const project = files.find(isProjectFile);
        if (project && onProjectFile) {
          const others = files.length - 1;
          setNotice(others > 0 ? t('cards.ignoredWithProject', { count: others }) : '');
          onProjectFile(project);
        } else {
          void add(looseFiles(files));
        }
      }}
    >
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.primary}
          onClick={() => inputRef.current?.click()}
          disabled={loading > 0}
        >
          {t('cards.add')}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          multiple
          hidden
          data-testid="file-input"
          onChange={(e) => {
            void add(looseFiles([...(e.target.files ?? [])]));
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className={styles.secondary}
          onClick={() => void addFolder()}
          disabled={loading > 0}
        >
          {t('cards.addFolder')}
        </button>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => useCardsStore.getState().addBlank()}
          disabled={cards.length === 0}
        >
          {t('cards.blank')}
        </button>
        {cards.length > 0 ? (
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              void confirmAction({
                title: t('cards.clearTitle'),
                message: t('cards.clearMessage'),
                confirmLabel: t('cards.clear'),
                danger: true,
              }).then((ok) => ok && useCardsStore.getState().clear());
            }}
          >
            {t('cards.clear')}
          </button>
        ) : null}
        <p className={styles.count} aria-live="polite">
          {cards.length > 0
            ? `${t('cards.files', { count: cards.length })} / ${t('cards.total', { count: total })}`
            : null}
        </p>
      </div>

      {pairing && lastPairing ? (
        <p className={styles.undo} role="status">
          {pairing.text}
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              useCardsStore.getState().undoPairing();
              if (pairing.enabledBacks) setBacksEnabled(false);
              setPairing(null);
            }}
          >
            {t('cards.undo')}
          </button>
        </p>
      ) : null}
      {lastRemoved ? (
        <p className={styles.undo} role="status">
          {lastRemoved.length === 1
            ? t('cards.removed', { name: lastRemoved[0].card.name || t('cards.blankName') })
            : t('cards.removedMany', { count: lastRemoved.length })}
          <button
            type="button"
            className={styles.link}
            onClick={() => useCardsStore.getState().undoRemove()}
          >
            {t('cards.undo')}
          </button>
        </p>
      ) : null}
      {notice ? <p className={styles.status}>{notice}</p> : null}
      {missingCount > 0 ? (
        <p className={styles.error} role="status">
          {t('cards.missingWarning', { count: missingCount })}
        </p>
      ) : null}
      {loading > 0 ? (
        <p className={styles.status} role="status">
          {t('cards.loading', { count: loading })}
        </p>
      ) : null}
      {failed.length > 0 ? (
        <p className={styles.error} role="alert">
          {t('cards.failed', { names: failed.join(', ') })}
          {heicOffline ? ` ${t('cards.heicOffline')}` : null}
        </p>
      ) : null}

      <OwnBacks />
      <SelectionBar selected={selectedCards} allIds={cards.map((c) => c.id)} />
      {cards.length === 0 ? (
        <div className={styles.empty}>
          <p>{t('cards.empty')}</p>
          <p className={styles.hint}>{t('cards.emptyHint')}</p>
          <p className={styles.hint}>
            {t('cards.emptyHelp')}{' '}
            <Link to="/help/getting-started">{t('help.topics.getting-started')}</Link>.
          </p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={onDragStart}
          onDragCancel={() => setDraggingId(null)}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={cards.map((c) => c.id)} strategy={rectSortingStrategy}>
            <ul className={styles.grid}>
              {cards.map((card, i) => (
                <CardTile
                  key={card.id}
                  card={card}
                  position={i + 1}
                  total={cards.length}
                  rotation={rotations[i]}
                  autoRotated={autoRotated[i]}
                  selected={selectedSet.has(card.id)}
                  selecting={selectedCards.length > 0}
                  groupDragging={
                    multiDragging && selectedSet.has(card.id) && card.id !== draggingId
                  }
                  onSelect={handleSelect}
                />
              ))}
            </ul>
          </SortableContext>
          <DragOverlay>
            {multiDragging ? (
              <div className={styles.dragStack}>
                {t('cards.dragMany', { count: selectedCards.length })}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {dropping ? (
        <div className={styles.dropOverlay} aria-hidden="true">
          {t('cards.dropHere')}
        </div>
      ) : null}
    </section>
  );
}
