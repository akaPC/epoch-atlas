import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { searchStore } from './searchStore';

interface SearchState {
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
}

const SearchContext = createContext<SearchState | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const open = useSyncExternalStore(searchStore.subscribe, searchStore.isOpen, searchStore.isOpenOnServer);
  const value = useMemo(() => ({ open, setOpen: searchStore.setOpen, toggle: searchStore.toggle }), [open]);
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearch(): SearchState {
  const ctx = useContext(SearchContext);
  if (!ctx) throw new Error('useSearch must be used inside SearchProvider');
  return ctx;
}
