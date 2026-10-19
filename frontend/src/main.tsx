import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ui/ErrorBoundary';
import './index.css';
import { enregistrerServiceWorker } from './lib/pwa';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Dernier recours : jamais de page blanche, même si l'en-tête ou le pied de page échoue */}
    <ErrorBoundary onHome={() => window.location.assign('/')}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// Application installable et utilisable en réseau faible (production seulement)
enregistrerServiceWorker();
