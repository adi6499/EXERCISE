import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App, { ErrorBoundary } from './App';
import { ensureDefaults } from './db/db';
import { initPwa } from './hooks/app';

// Ask the browser to keep FitMate's data even when storage runs low.
try {
  void navigator.storage?.persist?.();
} catch {
  /* not supported */
}

initPwa();

const root = createRoot(document.getElementById('root')!);

ensureDefaults()
  .catch(() => {
    /* IndexedDB unavailable (e.g. some private modes) — pages show defaults */
  })
  .finally(() => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  });
