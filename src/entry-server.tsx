/**
 * Server entry, used only by scripts/prerender.ts at build time. Renders one route to
 * HTML after every lazy route component and every record chunk it needs has loaded.
 */
import { StrictMode } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { Writable } from 'node:stream';
import { AppRoutes, ROUTER_BASENAME } from './app/App';
import { HeadContext, type PageHead } from './app/state/HeadContext';

export interface Rendered {
  html: string;
  head: PageHead;
}

export function render(route: string): Promise<Rendered> {
  const head: PageHead = {};
  const collect = (h: PageHead) => Object.assign(head, h);
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _enc, done) {
        chunks.push(chunk);
        done();
      },
      final(done) {
        resolve({ html: Buffer.concat(chunks).toString('utf8'), head });
        done();
      },
    });
    const stream = renderToPipeableStream(
      <StrictMode>
        <HeadContext.Provider value={collect}>
          <StaticRouter basename={ROUTER_BASENAME} location={`${ROUTER_BASENAME}${route}`}>
            <AppRoutes />
          </StaticRouter>
        </HeadContext.Provider>
      </StrictMode>,
      {
        // Wait for everything, so the page is complete HTML with no streaming scripts.
        onAllReady() {
          stream.pipe(sink);
        },
        onShellError: reject,
        onError(error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      },
    );
  });
}
