import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCardsStore, type CardImage } from '../../store/cardsStore';
import { useUiStore } from '../../store/uiStore';
import styles from './SelectionBar.module.css';

/**
 * Barra de acciones en lote que aparece encima de la lista cuando hay alguna carta seleccionada:
 * cambiar copias, mover al principio o al final, quitar y limpiar la selección.
 */
export function SelectionBar({ selected, allIds }: { selected: CardImage[]; allIds: string[] }) {
  const { t } = useTranslation();
  const inputId = useId();
  const ids = selected.map((c) => c.id);
  const idSet = new Set(ids);

  const sameCopies =
    selected.length > 0 && selected.every((c) => c.copies === selected[0].copies)
      ? String(selected[0].copies)
      : '';
  const [text, setText] = useState(sameCopies);
  const [lastDerived, setLastDerived] = useState(sameCopies);
  if (sameCopies !== lastDerived) {
    setLastDerived(sameCopies);
    setText(sameCopies);
  }

  const atStart =
    selected.length > 0 && allIds.slice(0, selected.length).every((id) => idSet.has(id));
  const atEnd = selected.length > 0 && allIds.slice(-selected.length).every((id) => idSet.has(id));
  const allMinCopies = selected.every((c) => c.copies <= 1);

  return (
    <div
      className={selected.length > 0 ? styles.bar : 'visually-hidden'}
      role={selected.length > 0 ? 'region' : undefined}
      aria-label={selected.length > 0 ? t('selection.bar') : undefined}
    >
      <span className={styles.count} aria-live="polite">
        {selected.length > 0 ? t('selection.count', { count: selected.length }) : ''}
      </span>
      {selected.length > 0 ? (
        <>
          <div className={styles.copies}>
            <label htmlFor={inputId} className={styles.label}>
              {t('selection.copies')}
            </label>
            <div className={styles.stepper}>
              <button
                type="button"
                aria-label={t('selection.copiesLess')}
                disabled={allMinCopies}
                onClick={() => useCardsStore.getState().adjustCopiesMany(ids, -1)}
              >
                −
              </button>
              <input
                id={inputId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="—"
                value={text}
                aria-label={t('selection.copiesValue')}
                onChange={(e) => {
                  setText(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isInteger(n) && n >= 1) {
                    setLastDerived(String(n));
                    useCardsStore.getState().setCopiesMany(ids, n);
                  }
                }}
                onBlur={() => setText(sameCopies)}
              />
              <button
                type="button"
                aria-label={t('selection.copiesMore')}
                onClick={() => useCardsStore.getState().adjustCopiesMany(ids, 1)}
              >
                +
              </button>
            </div>
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              disabled={atStart}
              onClick={() => useCardsStore.getState().moveMany(ids, 'start')}
            >
              {t('selection.moveStart')}
            </button>
            <button
              type="button"
              className={styles.button}
              disabled={atEnd}
              onClick={() => useCardsStore.getState().moveMany(ids, 'end')}
            >
              {t('selection.moveEnd')}
            </button>
            <button
              type="button"
              className={styles.danger}
              onClick={() => useCardsStore.getState().removeMany(ids)}
            >
              {t('selection.remove')}
            </button>
          </div>
          <button
            type="button"
            className={styles.close}
            aria-label={t('selection.clear')}
            title={t('selection.clear')}
            onClick={() => useUiStore.getState().clearSelection()}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </>
      ) : null}
    </div>
  );
}
