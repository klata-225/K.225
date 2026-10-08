import { expect, test } from '@playwright/test';
import { accepterConditions, verifierAccessibilite } from './outils';

/**
 * Déclaration de perte : les noms et lieux mal saisis sont arrêtés à l'écran,
 * message sous le champ, sans rien envoyer au serveur. Sur un écran de téléphone.
 */
test.use({ viewport: { width: 390, height: 844 } });

const MESSAGE_NOM = "Indiquez le nom et au moins un prénom, tels qu'ils figurent sur la pièce.";
const MESSAGE_LIEU = /Indiquez un lieu d'au moins 2 caractères avec au moins une lettre/;

test('déclaration de perte : nom incomplet ou lieu sans lettre refusés avant envoi', async ({ page }) => {
  const envois: string[] = [];
  page.on('request', r => {
    // Déclaration elle-même (pas la recherche de correspondances qui la suit)
    if (r.method() === 'POST' && /\/api\/v1\/document\/pertes\/$/.test(r.url())) envois.push(r.url());
  });

  await page.goto('/declarer/perte');
  await accepterConditions(page);
  await page.locator('#submit-declaration-btn').click();

  const nom = page.locator('#cni-ownerName');
  const erreurNom = page.locator('#cni-ownerName-error');
  await page.locator('#cni-birthDate').fill('1994-03-02');
  await page.locator('#cni-birthPlace').fill('Bouaké');

  // Un seul mot : il manque le prénom
  await nom.fill('Kouame');
  await page.locator('#submit-declaration-btn').click();
  await expect(erreurNom).toHaveText(MESSAGE_NOM);
  await expect(page.locator('#decl-place')).toHaveCount(0);
  await verifierAccessibilite(page, 'nom refusé');

  // Un chiffre dans le nom
  await nom.fill('Kouame 2Konan');
  await page.locator('#submit-declaration-btn').click();
  await expect(erreurNom).toHaveText(MESSAGE_NOM);
  await expect(page.locator('#decl-place')).toHaveCount(0);

  // Apostrophe et tiret sont permis : on passe à l'étape suivante
  await nom.fill("N'Guessan Aya-Marie");
  await page.locator('#submit-declaration-btn').click();
  const lieu = page.locator('#decl-place');
  await expect(lieu).toBeVisible();

  // Lieu fait seulement de chiffres
  await lieu.fill('12');
  await page.locator('#decl-phone').fill('07 07 07 07 31');
  await page.locator('#submit-declaration-btn').click();
  await expect(page.locator('#decl-place-error')).toHaveText(MESSAGE_LIEU);
  await expect(page.locator('#declaration-success')).toHaveCount(0);
  await verifierAccessibilite(page, 'lieu refusé');
  expect(envois, 'aucune déclaration envoyée tant que le formulaire est invalide').toEqual([]);

  // Un lieu avec un numéro de rue reste accepté : la déclaration part, une seule fois
  await lieu.fill('Rue 12, Cocody');
  await page.locator('#submit-declaration-btn').click();
  await expect(page.locator('#declaration-success')).toBeVisible();
  expect(envois).toHaveLength(1);
});
