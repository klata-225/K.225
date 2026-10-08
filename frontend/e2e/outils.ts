import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';

/**
 * Outils communs aux tests de bout en bout (parcours, validations).
 */

// Petite image PNG valide (photos de pièce et de pièce d'identité)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
export const photo = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/**
 * Aucune violation d'accessibilité grave ou critique sur l'écran affiché.
 * La mesure est refaite quelques fois : un écran encore en train d'apparaître
 * (fondu) donne un faux défaut de contraste, un vrai défaut échoue à chaque essai.
 */
export async function verifierAccessibilite(page: Page, ecran: string) {
  let graves: string[] = [];
  for (let essai = 0; essai < 4; essai += 1) {
    if (essai) await page.waitForTimeout(500);
    const resultat = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    graves = resultat.violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => `${ecran} — ${v.id} : ${v.nodes.slice(0, 3).map(n => `${n.target.join(' ')} (${n.failureSummary ?? ''})`).join(' | ')}`);
    if (graves.length === 0) return;
  }
  expect(graves, graves.join('\n')).toEqual([]);
}

/** Bandeau des conditions d'utilisation : accepté comme le ferait la personne. */
export async function accepterConditions(page: Page) {
  const bouton = page.getByRole('button', { name: /Accepter & Continuer/ });
  await bouton.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
  if (await bouton.isVisible()) await bouton.click();
}

/** Lit le code affiché en développement (« votre code est 123456 ») puis le saisit. */
export async function saisirCode(page: Page) {
  const notice = page.getByText(/votre code est \d{6}/);
  await expect(notice).toBeVisible();
  const code = (await notice.textContent())!.match(/(\d{6})/)![1];
  for (let i = 0; i < 6; i += 1) await page.locator(`#otp-${i}`).fill(code[i]);
  await page.locator('#submit-otp-btn').click();
}

/** Inscription complète dans la fenêtre de connexion (déjà ouverte en mode inscription). */
export async function inscrire(page: Page, prenom: string, nom: string, telephone: string) {
  await page.locator('#auth-firstName').fill(prenom);
  await page.locator('#auth-lastName').fill(nom);
  await page.locator('#submit-phone-btn').click();
  await page.locator('#auth-phone').fill(telephone);
  await page.locator('#auth-address').fill('Cocody, Riviera 3');
  await page.locator('#submit-phone-btn').click();
  await page.locator('#upload-recto-file').setInputFiles(photo('recto.png'));
  await page.locator('#upload-verso-file').setInputFiles(photo('verso.png'));
  await page.locator('#submit-phone-btn').click();
  await saisirCode(page);
  await expect(page.locator('#otp-auth-modal')).toBeHidden();
}
