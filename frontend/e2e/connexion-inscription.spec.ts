import { expect, Page, test } from '@playwright/test';
import { accepterConditions, donnees, photo, saisirCode, telephone } from './outils';

/**
 * Connexion et inscription ne se remplacent pas : un numéro sans compte est
 * renvoyé vers l'inscription, un numéro inscrit vers la connexion, sans SMS et
 * avec le numéro conservé.
 */
const INCONNU = "Ce numéro n'a pas de compte. Inscrivez-vous.";
const DEJA_INSCRIT = 'Ce numéro a déjà un compte. Connectez-vous.';

/** Numéro propre au projet (dev, build) : les deux partagent le même backend */
const numero = (cle: number) => telephone(cle + (test.info().project.name === 'build' ? 10 : 0));

async function ouvrir(page: Page, bouton: 'login' | 'register') {
  await page.goto('/');
  await accepterConditions(page);
  await page.locator('#nav-auth-menu-btn').click();
  await page.locator(`#nav-auth-${bouton}-btn`).click();
}

async function completerInscription(page: Page, saisie?: string) {
  await page.locator('#auth-firstName').fill('Awa');
  await page.locator('#auth-lastName').fill('Traore');
  await page.locator('#submit-phone-btn').click();
  if (saisie) await page.locator('#auth-phone').fill(saisie);
  await page.locator('#auth-address').fill('Cocody, Riviera 3');
  await page.locator('#submit-phone-btn').click();
  await page.locator('#upload-recto-file').setInputFiles(photo('recto.png'));
  await page.locator('#upload-verso-file').setInputFiles(photo('verso.png'));
  await page.locator('#submit-phone-btn').click();
}

test('connexion avec un numéro sans compte : renvoi vers l\'inscription, numéro conservé', async ({ page }) => {
  const personne = numero(60);
  await ouvrir(page, 'login');
  await page.locator('#auth-phone').fill(personne.saisie);
  await page.locator('#submit-phone-btn').click();

  await expect(page.getByText(INCONNU)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Créez votre compte' })).toBeVisible();
  await expect(page.locator('#otp-0')).toHaveCount(0);

  await completerInscription(page);
  await saisirCode(page);
  await expect(page.locator('#otp-auth-modal')).toBeHidden();
});

test('inscription avec un numéro déjà inscrit : renvoi vers la connexion, numéro conservé', async ({ page }) => {
  const personne = numero(61);
  donnees('compte', personne.api);
  await ouvrir(page, 'register');
  await completerInscription(page, personne.saisie);

  await expect(page.getByText(DEJA_INSCRIT)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bon retour parmi nous' })).toBeVisible();
  await expect(page.locator('#otp-0')).toHaveCount(0);

  await page.locator('#submit-phone-btn').click();
  await saisirCode(page);
  await expect(page.locator('#otp-auth-modal')).toBeHidden();
});
