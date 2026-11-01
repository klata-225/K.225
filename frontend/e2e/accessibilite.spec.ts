import { test } from '@playwright/test';
import { verifierAccessibilite } from './outils';

/**
 * Accessibilité (WCAG 2.1 AA) des pages publiques : aucune violation grave ou
 * critique (contraste, libellés, noms des boutons, structure).
 */
const PAGES = [
  ['accueil', '/'],
  ['déclarer une perte', '/declarer/perte'],
  ['déclarer une trouvaille', '/declarer/trouvaille'],
  ['suivi', '/suivi'],
  ['tarifs', '/tarifs'],
  ['comment ça marche', '/comment-ca-marche'],
  ['commissariat', '/commissariat'],
] as const;

for (const [nom, chemin] of PAGES) {
  test(`accessibilité : ${nom}`, async ({ page }) => {
    await page.goto(chemin);
    await page.waitForLoadState('networkidle');
    // Écran chargé à la demande : attendre qu'il remplace l'indicateur de chargement
    await page.locator('[aria-label="Chargement"]').waitFor({ state: 'hidden' });
    await page.waitForFunction(
      () => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
      undefined,
      { timeout: 5_000 }
    );
    // Le bandeau des CGU apparaît après ces animations : mesure refaite s'il est encore en fondu
    await verifierAccessibilite(page, nom);
  });
}
