import { useUiStore } from './uiStore';

const store = () => useUiStore.getState();

describe('uiStore selección múltiple', () => {
  beforeEach(() => store().clearSelection());

  it('marca y desmarca cartas de una en una', () => {
    store().toggleSelect('a');
    store().toggleSelect('b');
    expect(store().selectedIds).toEqual(['a', 'b']);
    store().toggleSelect('a');
    expect(store().selectedIds).toEqual(['b']);
  });

  it('selecciona un rango con Mayús desde la última carta tocada, en ambos sentidos', () => {
    const order = ['a', 'b', 'c', 'd', 'e'];
    store().toggleSelect('b');
    store().selectRange('d', order);
    expect(store().selectedIds).toEqual(['b', 'c', 'd']);

    store().clearSelection();
    store().toggleSelect('d');
    store().selectRange('b', order);
    expect(store().selectedIds).toEqual(['d', 'b', 'c']);
  });

  it('selecciona todas, limpia y descarta ids que ya no existen', () => {
    store().selectAll(['a', 'b', 'c']);
    expect(store().selectedIds).toEqual(['a', 'b', 'c']);
    store().pruneSelection(['a', 'c']);
    expect(store().selectedIds).toEqual(['a', 'c']);
    store().clearSelection();
    expect(store().selectedIds).toEqual([]);
  });
});
