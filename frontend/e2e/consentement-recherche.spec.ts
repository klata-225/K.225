import { expect, Page, Request, test } from '@playwright/test';
import { accepterConditions, connecter, donnees, lireApi, marquePassage, saisirCode, telephone, verifierAccessibilite } from './outils';

/**
 * Consentement aux CGU enregistré sur le serveur (version en vigueur
 * 2026-10), redemandé quand la version acceptée n'est plus la bonne ; et
 * recherche publique : un visiteur apprend seulement qu'une pièce existe, sans
 * lieu ni date.
 */

const CGU_VERSION = '2026-10';
const bandeau = (page: Page) => page.locator('#terms-consent-banner');

/** Envois de consentement de la page */
const suivreConsentements = (page: Page) => {
  const envois: Request[] = [];
  page.on('request', r => {
    if (r.method() === 'POST' && r.url().endsWith('/api/v1/compte/consentement/')) envois.push(r);
  });
  return envois;
};

/** Profil lu au chargement de l'espace */
const profil = (page: Page) =>
  page.waitForResponse(r => r.url().endsWith('/api/v1/compte/profil/') && r.request().method() === 'GET' && r.ok());

test.describe('consentement aux CGU', () => {
  test('accepté en visiteur puis envoyé au serveur à la connexion, une seule fois', async ({ page }) => {
    const titulaire = telephone(50);
    donnees('compte', titulaire.api);
    const envois = suivreConsentements(page);

    // Visiteur : bandeau accepté, accord gardé dans le navigateur avec sa version
    await page.goto('/');
    await expect(bandeau(page)).toBeVisible();
    await verifierAccessibilite(page, 'bandeau des CGU');
    await accepterConditions(page);
    await expect(bandeau(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('klata_cgu_accepted_version'))).toBe(CGU_VERSION);
    expect(envois).toHaveLength(0);

    // Connexion : l'accord part au serveur, avec la version en vigueur
    const reponse = page.waitForResponse(r => r.url().endsWith('/api/v1/compte/consentement/') && r.request().method() === 'POST');
    await connecter(page, titulaire.saisie);
    expect((await reponse).status()).toBe(201);
    expect(envois).toHaveLength(1);
    expect(envois[0].postDataJSON()).toEqual({ version: CGU_VERSION });
    expect(envois[0].headers().authorization).toMatch(/^Bearer /);

    // Rechargé : le serveur connaît l'accord, rien n'est redemandé ni renvoyé
    await page.goto('/espace');
    expect((await lireApi(page, '/api/v1/compte/profil/')).cgu_version).toBe(CGU_VERSION);
    await page.waitForTimeout(1_500); // le bandeau visiteur apparaît après 700 ms
    await expect(bandeau(page)).toHaveCount(0);
    expect(envois).toHaveLength(1);
  });

  test('version acceptée périmée : redemandée après la connexion, puis enregistrée', async ({ page }) => {
    const titulaire = telephone(51);
    donnees('consentement', titulaire.api, '2025-01');
    const envois = suivreConsentements(page);

    // Ancienne acceptation locale (« true » sans version) : le bandeau visiteur revient
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('klata_cgu_accepted', 'true');
    });
    await page.reload();
    await expect(bandeau(page)).toBeVisible();
    await expect(bandeau(page)).toContainText("Conditions Générales d'Utilisation");

    // Connexion sans accepter : le compte a accepté une ancienne version
    const lu = profil(page);
    await page.locator('#nav-auth-menu-btn').click();
    await page.locator('#nav-auth-login-btn').click();
    await page.locator('#auth-phone').fill(titulaire.saisie);
    await page.locator('#submit-phone-btn').click();
    await saisirCode(page);
    await expect(page.locator('#otp-auth-modal')).toBeHidden();
    const compte = await (await lu).json();
    expect(compte.cgu_version).toBe('2025-01');
    expect(compte.cgu_version_courante).toBe(CGU_VERSION);

    await expect(bandeau(page)).toContainText('Nos conditions ont changé');
    await expect(bandeau(page)).toContainText(`version ${CGU_VERSION}`);
    await verifierAccessibilite(page, 'CGU mises à jour');
    // Rien n'est envoyé sans l'accord de la personne
    await page.waitForTimeout(1_000);
    expect(envois).toHaveLength(0);

    const reponse = page.waitForResponse(r => r.url().endsWith('/api/v1/compte/consentement/') && r.request().method() === 'POST');
    await bandeau(page).getByRole('button', { name: /Accepter & Continuer/ }).click();
    expect((await reponse).status()).toBe(201);
    expect(envois.map(r => r.postDataJSON())).toEqual([{ version: CGU_VERSION }]);
    await expect(bandeau(page)).toHaveCount(0);

    await page.reload();
    expect((await lireApi(page, '/api/v1/compte/profil/')).cgu_version).toBe(CGU_VERSION);
    await page.waitForTimeout(1_500);
    await expect(bandeau(page)).toHaveCount(0);
  });
});

test('recherche publique : un visiteur sait qu\'une pièce existe, sans lieu ni date ; connecté, il les voit', async ({ page, browser }) => {
  const nom = `Koffi Adjoua B${marquePassage}`;
  const LIEU = 'Gare routière de Treichville';
  donnees('decouverte', telephone(52).api, nom.toUpperCase(), LIEU);

  // Visiteur, depuis l'accueil
  await page.goto('/');
  await accepterConditions(page);
  await page.locator('#hero-search-input').fill(nom);
  const recherche = page.waitForResponse(r => r.url().endsWith('/api/v1/document/pertes/rechercher/') && r.ok());
  await page.locator('#hero-search-submit-btn').click();
  const corps = await (await recherche).json();
  expect(corps.correspondance).toBe(true);
  expect(corps.resultats).toHaveLength(1);
  // Le serveur ne donne que l'identifiant et le type
  expect(Object.keys(corps.resultats[0]).sort()).toEqual(['id', 'type_document']);
  expect(JSON.stringify(corps)).not.toContain('Treichville');

  await expect(page.locator('#search-hidden-details')).toHaveText(corps.message);
  await expect(page.getByText('Une personne déclare avoir trouvé une pièce à ce nom')).toBeVisible();
  await expect(page.getByText(LIEU)).toHaveCount(0);
  await expect(page.getByText('02/09/2026')).toHaveCount(0);
  await expect(page.getByRole('button', { name: "C'est ma pièce, m'inscrire pour la récupérer" })).toBeVisible();
  await verifierAccessibilite(page, 'recherche visiteur');

  // Même chose depuis la page de suivi
  await page.goto('/suivi');
  await page.getByPlaceholder('Ex: Yao Kouassi Stéphane...').fill(nom);
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await expect(page.locator('#tracking-hidden-details')).toBeVisible();
  await expect(page.getByText(LIEU)).toHaveCount(0);

  // Contre-épreuve : connecté, le lieu de découverte est donné et rien n'est masqué
  const connecte = await (await browser.newContext()).newPage();
  const titulaire = telephone(53);
  donnees('compte', titulaire.api);
  await connecter(connecte, titulaire.saisie);
  await connecte.goto('/');
  await connecte.locator('#hero-search-input').fill(nom);
  await connecte.locator('#hero-search-submit-btn').click();
  await expect(connecte.getByText(LIEU)).toBeVisible();
  await expect(connecte.locator('#search-hidden-details')).toHaveCount(0);
});
