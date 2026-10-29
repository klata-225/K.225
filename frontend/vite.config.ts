import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';
import {APP_PATHS} from './src/lib/routes';

/**
 * Service worker (public/sw.js) : au build, on y injecte les adresses de
 * l'application (src/lib/routes.ts) et une version propre à ce build, pour que
 * chaque déploiement remplace l'ancien cache.
 */
function serviceWorker(): Plugin {
  let sortie = 'dist';
  return {
    name: 'klata-service-worker',
    apply: 'build',
    configResolved(config) {
      sortie = path.resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      const fichier = path.join(sortie, 'sw.js');
      if (!fs.existsSync(fichier)) return;
      const version = `v2-${Date.now().toString(36)}`;
      const source = fs.readFileSync(fichier, 'utf-8');
      const resultat = source
        .replace(/const VERSION = '[^']*'; \/\* klata:version \*\//, `const VERSION = '${version}'; /* klata:version */`)
        .replace(
          /\/\* klata:routes \*\/ \[[\s\S]*?\] \/\* fin klata:routes \*\//,
          `/* klata:routes */ ${JSON.stringify(APP_PATHS)} /* fin klata:routes */`,
        );
      if (!resultat.includes(version) || !resultat.includes(JSON.stringify(APP_PATHS))) {
        throw new Error('sw.js : marqueurs klata:version ou klata:routes introuvables.');
      }
      fs.writeFileSync(fichier, resultat);
    },
  };
}

/** Origine d'une URL absolue (API sur un autre domaine), sinon null : l'API est alors sur la même origine. */
const origineDe = (url?: string) => {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

/**
 * Content-Security-Policy de l'application, posée en balise meta dans le build.
 * L'en-tête HTTP équivalent (avec frame-ancestors, ignoré en meta) est à poser
 * sur le serveur web : voir docs/A_FAIRE_AVANT_PRODUCTION.md.
 */
export function politiqueSecurite(origineApi: string | null) {
  const api = origineApi ? ` ${origineApi}` : '';
  return [
    "default-src 'self'",
    "script-src 'self'",
    // Polices Google (feuille importée par index.css) ; styles React/motion posés par le CSSOM, autorisés
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    // Photos : aperçus data:/blob:, photos envoyées (liens signés de l'API : même origine ou domaine de l'API), avatars et logos des opérateurs
    `img-src 'self' data: blob: https://api.dicebear.com https://is1-ssl.mzstatic.com${api}`,
    `connect-src 'self'${api}`,
    // Caméra du lecteur de QR code
    "media-src 'self' blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

function contentSecurityPolicy(origineApi: string | null): Plugin {
  return {
    name: 'klata-csp',
    // En développement, le rechargement à chaud de React injecte un script en ligne : CSP au build seulement
    apply: 'build',
    transformIndexHtml(html) {
      const balise = `<meta http-equiv="Content-Security-Policy" content="${politiqueSecurite(origineApi)}" />`;
      if (!html.includes('<meta charset="UTF-8" />')) throw new Error('index.html : balise charset introuvable pour la CSP.');
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${balise}`);
    },
  };
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  // Backend Django en local (python manage.py runserver)
  const backend = env.VITE_BACKEND_URL || 'http://127.0.0.1:8000';
  return {
    plugins: [react(), tailwindcss(), serviceWorker(), contentSecurityPolicy(origineDe(env.VITE_API_URL))],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // L'API passe par le serveur de développement : même origine, donc pas de
      // CORS à configurer en local. Les photos envoyées sont servies par l'API
      // elle-même (liens signés /api/v1/fichiers/<jeton>/).
      proxy: {
        '/api': {target: backend, changeOrigin: true},
      },
      // Adresses publiques acceptées en plus de localhost, séparées par des virgules
      // (ex. « .trycloudflare.com » pour un tunnel de test des paiements)
      allowedHosts: env.VITE_HOTES_AUTORISES ? env.VITE_HOTES_AUTORISES.split(',').map(h => h.trim()) : undefined,
    },
  };
});
