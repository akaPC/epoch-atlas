/**
 * Atom feed of record updates. Built at generate time into public/feed.xml.
 * Links are absolute and point at the canonical host.
 */
import type { ChangeEntry } from './meta-types';
import { SITE_NAME, SITE_ORIGIN, SITE_URL, canonicalUrl } from './site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const KIND_LABEL = { event: 'Event', indicator: 'Leading indicator' } as const;

export function renderAtomFeed(changes: ChangeEntry[], limit = 60): string {
  const entries = changes.slice(0, limit);
  const updated = `${entries[0]?.date ?? '2026-09-04'}T12:00:00Z`;
  const host = SITE_ORIGIN.replace(/^https?:\/\//, '');
  const items = entries
    .map((c) => {
      const url = canonicalUrl(c.route);
      return [
        '  <entry>',
        `    <id>tag:${host},2026:epoch-atlas/${c.kind}/${c.id}/${c.date}</id>`,
        `    <title>${esc(`${KIND_LABEL[c.kind]} updated: ${c.title}`)}</title>`,
        `    <link rel="alternate" type="text/html" href="${esc(url)}"/>`,
        `    <updated>${c.date}T12:00:00Z</updated>`,
        `    <category term="${c.kind}"/>`,
        `    <summary>${esc(c.summary)}</summary>`,
        '  </entry>',
      ].join('\n');
    })
    .join('\n');
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <id>tag:${host},2026:epoch-atlas/changes</id>`,
    `  <title>${SITE_NAME}: record updates</title>`,
    '  <subtitle>What each content refresh changed, record by record.</subtitle>',
    `  <link rel="self" type="application/atom+xml" href="${SITE_URL}/feed.xml"/>`,
    `  <link rel="alternate" type="text/html" href="${SITE_URL}/changes"/>`,
    `  <updated>${updated}</updated>`,
    `  <author><name>${SITE_NAME}</name></author>`,
    items,
    '</feed>',
    '',
  ].join('\n');
}
