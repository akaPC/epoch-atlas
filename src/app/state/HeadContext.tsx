import { createContext } from 'react';

/** What a page declares about itself for the document head. */
export interface PageHead {
  title?: string;
  description?: string;
  /** Set by the not-found panel so the prerenderer can refuse to write a page for a dead route. */
  notFound?: boolean;
}

/**
 * Present only while prerendering: pages report their head through it during render.
 * In the browser the context is empty and the head is updated in an effect instead.
 */
export const HeadContext = createContext<((head: PageHead) => void) | null>(null);
