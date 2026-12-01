/**
 * Where the atlas lives. GitHub Pages is the canonical host; the Cloudflare mirror
 * serves the same pages and points its canonical links here.
 */
export const SITE_ORIGIN = 'https://akapc.github.io';
export const SITE_PATH = '/epoch-atlas';
export const SITE_URL = `${SITE_ORIGIN}${SITE_PATH}`;
export const SITE_NAME = 'Epoch Atlas';
export const SITE_DESCRIPTION =
  'An interactive atlas of human technological advancement from the first stone tools to the present, a multi-model AGI and ASI forecast, and field-by-field projections to 2126.';

/** Absolute canonical URL for an app route such as "/record/events/transistor". */
export function canonicalUrl(route: string): string {
  return route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`;
}
