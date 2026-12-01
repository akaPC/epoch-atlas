/**
 * Whether the search palette is open, held outside React.
 *
 * The keyboard shortcut is registered when this module is evaluated, which happens
 * before the page's load event. A listener registered in a React effect only exists
 * after the app has mounted, so a shortcut pressed right after load used to be lost.
 */
type Listener = () => void;

let open = false;
const listeners = new Set<Listener>();

function set(next: boolean) {
  if (next === open) return;
  open = next;
  for (const l of listeners) l();
}

export const searchStore = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  isOpen: () => open,
  /** Prerendered pages always start with the palette closed. */
  isOpenOnServer: () => false,
  setOpen: set,
  toggle: () => set(!open),
};

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchStore.toggle();
    }
    if (e.key === 'Escape') searchStore.setOpen(false);
  });
}
