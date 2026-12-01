import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionHeader } from '@/components/SectionHeader';
import { Stat } from '@/components/Stat';
import { useFocusLabel } from '@/app/state/FocusContext';
import { readChanges } from '@/data/load';
import type { ChangeEntry, ChangeKind } from '@/data/meta-types';
import { CHANGE_KINDS, CHANGE_KIND_LABELS } from '@/data/constants';

const ACCENT = { cyan: 'text-cyan', amber: 'text-amber', red: 'text-red' } as const;

export default function ChangesPage() {
  useFocusLabel('ATLAS // RECENT CHANGES', 'Recent changes', 'What each content refresh changed in Epoch Atlas, record by record, newest first.');
  const changes = readChanges();
  const [kind, setKind] = useState<'all' | ChangeKind>('all');
  const shown = kind === 'all' ? changes : changes.filter((c) => c.kind === kind);
  const byDate = new Map<string, ChangeEntry[]>();
  for (const c of shown) byDate.set(c.date, [...(byDate.get(c.date) ?? []), c]);
  const refreshes = new Set(changes.map((c) => c.date)).size;

  return (
    <>
      <SectionHeader
        as="h1"
        index="//"
        code="RECENT CHANGES"
        title="What each refresh changed"
        subtitle="The atlas is re-checked against new sources every week. When a refresh changes a record, it appends a dated note to that record saying what changed. This page lists those notes, newest first. A record that was re-checked and left alone does not appear."
        actions={
          <a href={`${import.meta.env.BASE_URL}feed.xml`} className="btn" data-testid="feed-link">
            Atom feed
          </a>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="REFRESHES LISTED" value={refreshes} />
        <Stat label="RECORD UPDATES" value={changes.length} />
        <Stat label="LATEST" value={changes[0]?.date ?? 'none'} accent="amber" />
        <Stat label="SHOWN" value={shown.length} accent="red" />
      </div>
      <div className="mb-6 flex flex-wrap gap-1" role="group" aria-label="Filter by record type">
        <button type="button" className="chip" aria-pressed={kind === 'all'} onClick={() => setKind('all')}>
          All
        </button>
        {CHANGE_KINDS.filter((k) => changes.some((c) => c.kind === k)).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {CHANGE_KIND_LABELS[k].plural}
          </button>
        ))}
      </div>

      {byDate.size === 0 ? (
        <p className="panel brackets p-5 text-sm text-secondary">No record updates have been logged yet.</p>
      ) : (
        <div className="space-y-6" data-testid="changes-list">
          {Array.from(byDate.entries()).map(([date, items]) => (
            <section key={date} className="panel brackets p-5" data-testid="changes-refresh">
              <h2 className="flex flex-wrap items-baseline gap-3 text-2xl">
                <time dateTime={date}>{date}</time>
                <span className="font-mono text-[0.66rem] tracking-[0.12em] text-secondary">
                  {items.length} RECORD{items.length === 1 ? '' : 'S'} UPDATED
                </span>
              </h2>
              <ul className="mt-3 divide-y divide-hairline">
                {items.map((c) => (
                  <li key={`${c.kind}-${c.id}`} className="py-3" data-testid="change-entry">
                    <div className={`font-mono text-[0.62rem] tracking-[0.12em] ${ACCENT[CHANGE_KIND_LABELS[c.kind].accent]}`}>{CHANGE_KIND_LABELS[c.kind].label.toUpperCase()}</div>
                    <Link to={c.route} className="inline-block py-1 text-primary hover:text-cyan">
                      {c.title}
                    </Link>
                    <p className="text-sm text-secondary">{c.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
