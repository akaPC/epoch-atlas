import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app/App';
import './styles/index.css';

registerSW({ immediate: true });

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

/**
 * A prerendered page carries the route it was built for. Hydrate when the browser is on
 * exactly that route with no query string (a query can change what the page shows, and
 * the prerendered markup would not match). Otherwise this is the bare shell, or a
 * fallback page served for some other address: render from scratch.
 */
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const here = window.location.pathname.slice(base.length).replace(/\/+$/, '') || '/';
const prerendered = root.dataset.route;

if (prerendered === here && window.location.search === '' && root.firstElementChild) {
  root.dataset.mode = 'hydrated';
  hydrateRoot(root, app);
} else {
  root.dataset.mode = 'rendered';
  root.textContent = '';
  createRoot(root).render(app);
}
