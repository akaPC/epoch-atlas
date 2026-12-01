import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import mdx from '@mdx-js/rollup';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';

function gitHash(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
}

/**
 * Base path. GitHub Pages serves the atlas under /epoch-atlas/; Cloudflare Workers
 * serves it from the root. Set ATLAS_BASE=/ for a root deploy.
 */
const base = process.env.ATLAS_BASE ?? '/epoch-atlas/';

/** Modules that hold record text; each becomes an on-demand chunk (see src/data/load.ts). */
const BUILD_STAMP = String(Date.now());

const DATA_MODULE = /\/src\/data\/(epochs\/|horizon\/|forecasts\/|generated\/(citations|changes))/;

/** Fonts used above the fold on every page. Preloading them removes the swap reflow. */
const PRELOAD_FONTS = [
  /barlow-condensed-latin-600-normal-.*\.woff2$/,
  /ibm-plex-sans-latin-400-normal-.*\.woff2$/,
  /jetbrains-mono-latin-400-normal-.*\.woff2$/,
];

function preloadFonts(): Plugin {
  return {
    name: 'atlas-preload-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        return Object.keys(ctx.bundle)
          .filter((file) => PRELOAD_FONTS.some((re) => re.test(file)))
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              href: `${base}${file}`,
              crossorigin: '',
            },
            injectTo: 'head' as const,
          }));
      },
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  base,
  define: {
    __BUILD_HASH__: JSON.stringify(
      process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) : gitHash(),
    ),
    // Date only: the client and server builds run seconds apart and must agree.
    __BUILD_TIME__: JSON.stringify(
      process.env.ATLAS_TODAY ?? new Date().toISOString().slice(0, 10),
    ),
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    { enforce: 'pre', ...mdx({ providerImportSource: '@mdx-js/react' }) },
    react({ include: /\.(mdx|js|jsx|ts|tsx)$/ }),
    preloadFonts(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'robots.txt'],
      manifest: {
        name: 'Epoch Atlas',
        short_name: 'Epoch Atlas',
        description:
          'Interactive atlas of human technological advancement, AGI and ASI forecasting, and 100-year projections.',
        theme_color: '#05070a',
        background_color: '#05070a',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // Precache the application shell only: code, styles, the Latin fonts and icons.
        // Record text (assets/data) and the search index are fetched on demand and kept
        // by the runtime caches below, so a page that has been read stays readable offline.
        globPatterns: [
          '**/*.{js,css,svg,webmanifest}',
          'icon-*.png',
          'assets/*-latin-[0-9][0-9][0-9]-normal-*.woff2',
        ],
        // shell.html (the app with an empty root) is written after this build by
        // scripts/prerender.ts. Navigations fall back to it; prerendered pages are for
        // first visits, crawlers and link previews and are not precached.
        additionalManifestEntries: [{ url: 'shell.html', revision: BUILD_STAMP }],
        globIgnores: ['assets/data/**', 'search-index.json'],
        navigateFallback: `${base}shell.html`,
        navigateFallbackDenylist: [/\.[a-z0-9]+$/i],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/assets/data/'),
            handler: 'CacheFirst',
            options: { cacheName: 'atlas-data', expiration: { maxEntries: 120 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith('/search-index.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'atlas-search', expiration: { maxEntries: 2 } },
          },
          {
            urlPattern: ({ url }) => /\/assets\/.*\.woff2?$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'atlas-fonts', expiration: { maxEntries: 40 } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    // The prerenderer reads the manifest to preload each page's own chunks.
    manifest: true,
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    // The server build (scripts/prerender.ts) keeps Rollup's defaults: its dependencies are external.
    rollupOptions: isSsrBuild
      ? {}
      : {
          output: {
            // Record text chunks go under assets/data/ so the service worker can tell them
            // apart from application code.
            chunkFileNames: (chunk) => {
              const id = chunk.facadeModuleId ?? chunk.moduleIds[chunk.moduleIds.length - 1] ?? '';
              return DATA_MODULE.test(id)
                ? 'assets/data/[name]-[hash].js'
                : 'assets/[name]-[hash].js';
            },
            manualChunks: {
              vendor: ['react', 'react-dom', 'react-router-dom'],
              d3: ['d3'],
            },
          },
        },
  },
}));
