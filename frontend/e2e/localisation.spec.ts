import { expect, Request, test } from '@playwright/test';
import { accepterConditions, verifierAccessibilite } from './outils';

/**
 * Déclaration de perte d'une carte d'identité et d'un passeport : lieu de
 * naissance suggéré (découpage ivoirien), naissance à l'étranger, pays de
 * délivrance du passeport. Au clavier, sur un écran de téléphone, et ce qui
 * part au serveur : des codes ISO à deux lettres.
 */
test.use({ viewport: { width: 390, height: 844 } });

test('perte : lieu de naissance suggéré, pays de naissance et de délivrance envoyés en code ISO', async ({ page }) => {
  const envois: Request[] = [];
  page.on('request', r => {
    // Déclaration elle-même (pas la recherche de correspondances qui la suit)
    if (r.method() === 'POST' && /\/api\/v1\/document\/pertes\/$/.test(r.url())) envois.push(r);
  });

  await page.goto('/declarer/perte');
  await accepterConditions(page);

  // Étape 1 : la carte d'identité (cochée d'office) et le passeport
  await page.getByRole('checkbox', { name: /Passeport/ }).click();
  await page.locator('#submit-declaration-btn').click();

  await page.locator('#shared-name').fill("N'Guessan Aya-Marie");
  await page.locator('#cni-birthDate').fill('1994-03-02');

  // Lieu de naissance : « Boua » propose Bouaké, sans remplacer la saisie
  const lieu = page.locator('#cni-birthPlace');
  const liste = page.locator('#cni-birthPlace-liste');
  await lieu.pressSequentially('Boua');
  await expect(liste.getByRole('option').first()).toContainText('Bouaké');
  await expect(lieu).toHaveAttribute('aria-expanded', 'true');
  await expect(lieu).toHaveValue('Boua');
  await verifierAccessibilite(page, 'suggestions du lieu de naissance');

  // Échap ferme la liste : la saisie libre reste telle quelle
  await lieu.press('Escape');
  await expect(lieu).toHaveAttribute('aria-expanded', 'false');
  await expect(lieu).toHaveValue('Boua');

  // Flèche bas puis Entrée : Bouaké est choisie, le formulaire ne part pas
  await lieu.press('ArrowDown');
  await expect(lieu).toHaveAttribute('aria-activedescendant', 'cni-birthPlace-option-0');
  await expect(page.locator('#cni-birthPlace-option-0')).toContainText('Bouaké');
  await lieu.press('Enter');
  await expect(lieu).toHaveValue('Bouaké');
  await expect(liste).toBeHidden();
  await expect(page.locator('#decl-place')).toHaveCount(0);

  // Saisie libre d'un lieu absent des suggestions : gardée telle quelle à la sortie du champ
  await lieu.fill('');
  await lieu.pressSequentially('Quartier Dar-es-Salam');
  await lieu.press('Tab');
  await expect(lieu).toHaveValue('Quartier Dar-es-Salam');

  // Né(e) à l'étranger : le pays de naissance est demandé, sans la Côte d'Ivoire
  await expect(page.getByLabel('Pays de naissance')).toHaveCount(0);
  await page.getByLabel('Né(e) à l’étranger').check();
  const paysNaissance = page.getByLabel('Pays de naissance');
  await expect(paysNaissance).toBeVisible();
  await lieu.fill('Ouagadougou');
  await paysNaissance.click();
  await paysNaissance.pressSequentially('cote');
  await expect(page.locator('#cni-birthCountry-liste').getByRole('option', { name: "Côte d'Ivoire" })).toHaveCount(0);
  await paysNaissance.fill('');
  await paysNaissance.pressSequentially('burk');
  await expect(page.locator('#cni-birthCountry-option-0')).toContainText('Burkina Faso');
  await paysNaissance.press('Enter');
  await expect(paysNaissance).toHaveValue('Burkina Faso');
  await verifierAccessibilite(page, 'pays de naissance');

  // Passeport : délivré en Côte d'Ivoire par défaut, changé pour la France
  await page.getByRole('tab', { name: /Passeport/ }).click();
  const paysDelivrance = page.getByLabel('Pays de délivrance');
  await expect(paysDelivrance).toHaveValue("Côte d'Ivoire");
  await paysDelivrance.click();
  await paysDelivrance.fill('');
  await paysDelivrance.pressSequentially('France');
  await expect(page.locator('#passport-issuingCountry-option-0')).toContainText('France');
  await paysDelivrance.press('Enter');
  await expect(paysDelivrance).toHaveValue('France');
  await verifierAccessibilite(page, 'pays de délivrance');

  // Étape 2 : lieu et contact, puis envoi
  await page.locator('#submit-declaration-btn').click();
  await page.locator('#decl-place').fill('Cocody, Riviera 3');
  await page.locator('#decl-phone').fill('07 07 07 07 32');
  await page.locator('#submit-declaration-btn').click();
  await expect(page.locator('#declaration-success')).toBeVisible();

  // Une déclaration par pièce, chacune acceptée, pays en code alpha-2
  expect(envois).toHaveLength(2);
  const corps = envois.map(r => r.postDataJSON());
  for (const r of envois) expect((await r.response())?.status()).toBe(201);
  const carte = corps.find(c => 'pays_naissance' in c);
  const passeport = corps.find(c => 'pays_delivrance' in c);
  expect(carte, 'déclaration de la carte avec le pays de naissance').toBeTruthy();
  expect(passeport, 'déclaration du passeport avec le pays de délivrance').toBeTruthy();
  expect(carte.pays_naissance).toBe('BF');
  expect(carte.lieu_naissance).toBe('Ouagadougou');
  expect(carte).not.toHaveProperty('pays_delivrance');
  expect(passeport.pays_delivrance).toBe('FR');
  expect(passeport).not.toHaveProperty('pays_naissance');
});
