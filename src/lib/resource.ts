/**
 * A minimal Suspense resource cache. `read` returns the value if it is loaded, throws
 * the pending promise if it is loading (React suspends and retries), and throws the
 * error if loading failed (the nearest error boundary renders).
 *
 * The same code runs on the server during prerendering, where React waits for every
 * pending resource before it emits the page.
 */
type Entry<T> =
  | { status: 'pending'; promise: Promise<void> }
  | { status: 'done'; value: T }
  | { status: 'error'; error: unknown };

const cache = new Map<string, Entry<unknown>>();

function start<T>(key: string, loader: () => Promise<T>): Entry<T> {
  const entry: Entry<T> = {
    status: 'pending',
    promise: loader().then(
      (value) => {
        cache.set(key, { status: 'done', value });
      },
      (error: unknown) => {
        cache.set(key, { status: 'error', error });
      },
    ),
  };
  cache.set(key, entry);
  return entry;
}

export function read<T>(key: string, loader: () => Promise<T>): T {
  const entry = (cache.get(key) as Entry<T> | undefined) ?? start(key, loader);
  if (entry.status === 'done') return entry.value;
  if (entry.status === 'error') throw entry.error;
  throw entry.promise;
}

/** Start loading without suspending, for example on link hover. */
export function preload<T>(key: string, loader: () => Promise<T>): void {
  if (!cache.has(key)) start(key, loader);
}

/** Forget a failed load so the next read tries again. */
export function forget(key?: string): void {
  if (key) cache.delete(key);
  else for (const [k, v] of cache) if (v.status === 'error') cache.delete(k);
}
