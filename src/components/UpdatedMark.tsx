import { Link } from 'react-router-dom';

/**
 * Marks a record changed by a recent refresh. `since` is the cutoff the build wrote
 * into the metadata index (30 days before the build), so server and client agree.
 */
export function UpdatedMark({ date, since, link = false }: { date?: string; since: string; link?: boolean }) {
  if (!date || date < since) return null;
  const cls = 'inline-flex items-center border border-amber-dim px-1.5 py-0.5 font-mono text-[0.62rem] tracking-[0.12em] text-amber';
  const text = `UPDATED ${date}`;
  if (link)
    return (
      <Link to="/changes" className={`${cls} hover:bg-hover`} data-testid="updated-mark">
        {text}
      </Link>
    );
  return (
    <span className={cls} data-testid="updated-mark">
      {text}
    </span>
  );
}
