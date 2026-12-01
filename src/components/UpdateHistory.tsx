import type { Update } from '@/data/schema';
import { SourceList } from './SourceList';

/** A record's update history, newest first. Renders nothing for a record that has none. */
export function UpdateHistory({ updates, compact = false }: { updates?: Update[]; compact?: boolean }) {
  if (!updates?.length) return null;
  const ordered = [...updates].reverse();
  return (
    <ol className={compact ? 'space-y-3' : 'mt-3 space-y-4'} data-testid="update-history">
      {ordered.map((u) => (
        <li key={u.date} className="border-l border-hairline pl-3">
          <time dateTime={u.date} className="font-mono text-[0.66rem] tracking-[0.12em] text-amber">
            {u.date}
          </time>
          <p className="mt-1 text-sm text-secondary">{u.summary}</p>
          {u.sources && u.sources.length > 0 && (
            <div className="mt-2">
              <SourceList sources={u.sources} compact />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
