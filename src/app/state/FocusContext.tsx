import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { HeadContext } from './HeadContext';
import { SITE_DESCRIPTION, SITE_NAME, canonicalUrl } from '@/data/site';

interface FocusState {
  focus: string;
  setFocus: (label: string) => void;
}

const FocusContext = createContext<FocusState | null>(null);

export function FocusProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState('ATLAS // OVERVIEW');
  const value = useMemo(() => ({ focus, setFocus }), [focus]);
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export function useFocus(): FocusState {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error('useFocus must be used inside FocusProvider');
  return ctx;
}

export const pageTitle = (title?: string) => (title ? `${title} | ${SITE_NAME}` : SITE_NAME);

function setMeta(selector: string, attr: 'content' | 'href', value: string) {
  document.head.querySelector(selector)?.setAttribute(attr, value);
}

/**
 * Declare what this page is: the status bar label, the document title and the meta
 * description. While prerendering, the title and description go to the head collector;
 * in the browser they are applied to the document after navigation.
 */
export function useFocusLabel(label: string, title?: string, description?: string) {
  const { setFocus } = useFocus();
  const collect = useContext(HeadContext);
  const { pathname } = useLocation();
  if (collect) collect({ title, description });
  useEffect(() => {
    setFocus(label);
    document.title = pageTitle(title);
    const text = description ?? SITE_DESCRIPTION;
    const url = canonicalUrl(pathname.replace(/\/+$/, '') || '/');
    setMeta('meta[name="description"]', 'content', text);
    setMeta('meta[property="og:description"]', 'content', text);
    setMeta('meta[property="og:title"]', 'content', pageTitle(title));
    setMeta('meta[property="og:url"]', 'content', url);
    setMeta('link[rel="canonical"]', 'href', url);
  }, [label, title, description, pathname, setFocus]);
}

/** Mark the current render as a dead route (prerendering only). */
export function useNotFound() {
  const collect = useContext(HeadContext);
  if (collect) collect({ notFound: true });
}
