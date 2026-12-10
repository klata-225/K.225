import { expect, test } from '@playwright/test';
import { accepterConditions, connecter, donnees, telephone } from './outils';

/** Le pied de page (et son lien vers l'espace commissariat) est réservé aux pages publiques des visiteurs. */
const pied = '#main-footer';

test('visible sur les pages publiques et sous la connexion, absent ailleurs', async ({ page }) => {
  await page.goto('/');
  await accepterConditions(page);
  await expect(page.locator(pied)).toBeVisible();

  await page.locator('#nav-auth-menu-btn').click();
  await page.locator('#nav-auth-login-btn').click();
  await expect(page.locator('#otp-auth-modal')).toBeVisible();
  await expect(page.locator(pied)).toBeAttached();

  for (const adresse of ['/tarifs', '/a-propos', '/comment-ca-marche', '/mentions-legales']) {
    await page.goto(adresse);
    await expect(page.locator(pied)).toBeVisible();
  }

  await page.goto('/declarer/perte');
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator(pied)).toHaveCount(0);
});

test('absent une fois connecté, même sur les pages publiques', async ({ page }) => {
  const personne = telephone(test.info().project.name === 'build' ? 72 : 62);
  donnees('compte', personne.api);
  await connecter(page, personne.saisie);
  await expect(page.locator(pied)).toHaveCount(0);
  for (const adresse of ['/', '/tarifs', '/mentions-legales']) {
    await page.goto(adresse);
    await expect(page.locator('#nav-notifications-btn:visible')).toBeVisible();
    await expect(page.locator(pied)).toHaveCount(0);
  }

  // Les pages légales restent accessibles depuis l'espace (Paramètres)
  await page.goto('/espace/parametres');
  await page.locator('#account-legal-link').click();
  await expect(page).toHaveURL(/mentions-legales/);
  await expect(page.locator(pied)).toHaveCount(0);
});
