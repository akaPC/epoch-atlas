import { useEffect, useState } from 'react';

function format(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}Z`;
}

export function UtcClock() {
  // Empty until mounted: the clock cannot be prerendered.
  const [now, setNow] = useState('');
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first tick, after hydration
    setNow(format(new Date()));
    const id = window.setInterval(() => setNow(format(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <time className="inline-block min-w-[10.5rem] font-mono text-[0.7rem] tracking-[0.12em] text-secondary" dateTime={now || undefined} aria-label="Current UTC time">
      {now}
    </time>
  );
}
