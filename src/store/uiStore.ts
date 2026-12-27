import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';

interface UiState {
  theme: ThemePreference;
  /** Enviar estadísticas anónimas de uso (se puede desactivar en Privacidad). */
  analytics: boolean;
  /** Cartas seleccionadas en la lista (por id). No se guarda en el navegador ni en el proyecto. */
  selectedIds: string[];
  /** Última carta tocada al seleccionar, para calcular rangos con Mayús+clic. */
  selectionAnchor: string | null;
  setTheme: (theme: ThemePreference) => void;
  setAnalytics: (analytics: boolean) => void;
  toggleSelect: (id: string) => void;
  selectRange: (id: string, orderedIds: string[]) => void;
  selectAll: (orderedIds: string[]) => void;
  clearSelection: () => void;
  pruneSelection: (validIds: string[]) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'system',
      analytics: true,
      selectedIds: [],
      selectionAnchor: null,
      setTheme: (theme) => set({ theme }),
      setAnalytics: (analytics) => set({ analytics }),
      toggleSelect: (id) =>
        set((s) => ({
          selectedIds: s.selectedIds.includes(id)
            ? s.selectedIds.filter((x) => x !== id)
            : [...s.selectedIds, id],
          selectionAnchor: id,
        })),
      selectRange: (id, orderedIds) =>
        set((s) => {
          const to = orderedIds.indexOf(id);
          if (to === -1) return s;
          const from = s.selectionAnchor ? orderedIds.indexOf(s.selectionAnchor) : -1;
          if (from === -1) return { selectedIds: [id], selectionAnchor: id };
          const range = orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1);
          const merged = [...s.selectedIds];
          for (const item of range) {
            if (!merged.includes(item)) merged.push(item);
          }
          return { selectedIds: merged };
        }),
      selectAll: (orderedIds) =>
        set({ selectedIds: [...orderedIds], selectionAnchor: orderedIds[0] ?? null }),
      clearSelection: () =>
        set((s) =>
          s.selectedIds.length === 0 && s.selectionAnchor === null
            ? s
            : { selectedIds: [], selectionAnchor: null },
        ),
      pruneSelection: (validIds) =>
        set((s) => {
          if (s.selectedIds.length === 0 && s.selectionAnchor === null) return s;
          const valid = new Set(validIds);
          const selectedIds = s.selectedIds.filter((id) => valid.has(id));
          const selectionAnchor =
            s.selectionAnchor && valid.has(s.selectionAnchor) ? s.selectionAnchor : null;
          if (
            selectedIds.length === s.selectedIds.length &&
            selectionAnchor === s.selectionAnchor
          ) {
            return s;
          }
          return { selectedIds, selectionAnchor };
        }),
    }),
    {
      name: 'pnp-cards-ui',
      partialize: (s) => ({ theme: s.theme, analytics: s.analytics }),
    },
  ),
);
