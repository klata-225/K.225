import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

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
    const resultat = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const graves = resultat.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
    const resume = graves.map(v => `${v.id} (${v.impact}) : ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    expect(resume, resume.join('\n')).toEqual([]);
  });
}
