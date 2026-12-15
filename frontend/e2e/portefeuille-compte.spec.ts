import { expect, Page, Request, test } from '@playwright/test';
import { connecter, dernierSms, donnees, lireApi, poste, telephone, verifierAccessibilite } from './outils';

/**
 * Argent et compte : retrait vers le numéro du compte (sans code), puis vers un
 * autre numéro (code SMS exigé, faux code refusé, bon code accepté) ;
 * suppression du compte refusée tant qu'il reste de l'argent, acceptée sinon.
 *
 * Le code de retrait n'est jamais renvoyé par l'API ni écrit en clair dans les
 * journaux : il est lu dans la boîte SMS du banc de test (e2e/backend.py).
 */

const MESSAGE_CODE_FAUX = 'Code invalide ou expiré. Demandez un nouveau code.';

const jetons = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('klata.jetons') ?? 'null') as { access: string; refresh: string } | null);

/** Demandes de retrait envoyées par la page */
const suivreRetraits = (page: Page) => {
  const envois: Request[] = [];
  page.on('request', r => {
    if (r.method() === 'POST' && /\/api\/v1\/transaction\/retraits\/$/.test(r.url())) envois.push(r);
  });
  return envois;
};

test('retrait : vers le numéro du compte sans code, vers un autre numéro avec le code reçu par SMS', async ({ page }) => {
  const inventeur = telephone(40);
  const autreNumero = telephone(42);
  const { disponible } = donnees('gain', inventeur.api, telephone(41).api, poste(4));
  expect(disponible).toBe(2500);
  donnees('identite', inventeur.api);
  const envois = suivreRetraits(page);

  await connecter(page, inventeur.saisie);
  await page.goto('/espace/argent/retrait');
  await expect(page.locator('#withdraw-amount')).toBeVisible();
  await verifierAccessibilite(page, 'retrait');

  // 1. Vers le numéro du compte : aucun code demandé
  await page.locator('#withdraw-amount').fill('1000');
  await page.locator('#withdraw-phone').fill(inventeur.saisie);
  await expect(page.locator('#withdraw-code-box')).toHaveCount(0);
  const premier = page.waitForResponse(r => /\/transaction\/retraits\/$/.test(r.url()) && r.request().method() === 'POST');
  await page.locator('#withdraw-submit').click();
  expect((await premier).status()).toBe(201);
  expect(envois[0].postDataJSON()).not.toHaveProperty('code');
  await expect(page.getByText('Demande envoyée')).toBeVisible();
  await page.getByRole('button', { name: 'Terminer' }).click();

  // 2. Vers un autre numéro : encadré du code
  await page.goto('/espace/argent/retrait');
  await page.locator('#withdraw-amount').fill('1000');
  await page.locator('#withdraw-phone').fill(autreNumero.saisie);
  const encadre = page.locator('#withdraw-code-box');
  await expect(encadre).toBeVisible();
  await expect(encadre).toContainText(inventeur.api);
  await verifierAccessibilite(page, 'retrait vers un autre numéro');

  // Sans code : bloqué à l'écran, rien n'est envoyé
  await page.locator('#withdraw-submit').click();
  await expect(encadre.getByRole('alert')).toHaveText('Recevez d’abord un code sur le téléphone de votre compte.');
  expect(envois).toHaveLength(1);

  // Le serveur l'exige aussi : une demande directe sans code est refusée sur le champ « code »
  const sansCode = await page.request.post('/api/v1/transaction/retraits/', {
    data: { montant: '1000', operateur: 'orange', telephone: autreNumero.api },
    headers: { Authorization: `Bearer ${(await jetons(page))!.access}` },
  });
  expect(sansCode.status()).toBe(400);
  expect((await sansCode.json()).champs?.code?.[0] ?? (await sansCode.text())).toMatch(/code/);

  // Code demandé : envoyé au téléphone du compte, pas au numéro à créditer
  const envoiCode = page.waitForResponse(r => r.url().endsWith('/transaction/retraits/code/') && r.request().method() === 'POST');
  await page.locator('#withdraw-code-send').click();
  expect((await envoiCode).status()).toBe(200);
  await expect(page.locator('#withdraw-code')).toBeVisible();
  const sms = await dernierSms(inventeur.api, /retrait vers un autre numéro/);
  const code = sms.match(/(\d{6})/)![1];

  // Faux code : refusé par le serveur, message sous le champ
  const faux = String((Number(code) + 1) % 1_000_000).padStart(6, '0');
  await page.locator('#withdraw-code').fill(faux);
  const refus = page.waitForResponse(r => /\/transaction\/retraits\/$/.test(r.url()) && r.request().method() === 'POST');
  await page.locator('#withdraw-submit').click();
  expect((await refus).status()).toBe(400);
  await expect(page.locator('#withdraw-code-error')).toHaveText(MESSAGE_CODE_FAUX);
  await expect(page.getByText('Demande envoyée')).toHaveCount(0);

  // Bon code : demande acceptée, vers l'autre numéro
  await page.locator('#withdraw-code').fill(code);
  const accepte = page.waitForResponse(r => /\/transaction\/retraits\/$/.test(r.url()) && r.request().method() === 'POST');
  await page.locator('#withdraw-submit').click();
  const reponse = await accepte;
  expect(reponse.status()).toBe(201);
  expect(envois.at(-1)!.postDataJSON()).toMatchObject({ telephone: autreNumero.api, code, montant: '1000' });
  await expect(page.getByText('Demande envoyée')).toBeVisible();
  await expect(page.getByText(autreNumero.api)).toBeVisible();

  // Solde : 2 500 − 2 × 1 000
  expect(Number((await lireApi(page, '/api/v1/transaction/portefeuille/')).disponible)).toBe(500);
});

test('suppression du compte : refusée avec de l\'argent sur le solde, message affiché, compte intact', async ({ page }) => {
  const inventeur = telephone(43);
  donnees('gain', inventeur.api, telephone(44).api, poste(5));
  await connecter(page, inventeur.saisie);
  await page.goto('/espace/parametres');

  await page.locator('#account-delete-open').click();
  const confirmation = page.locator('#account-delete-confirm');
  await expect(confirmation).toBeVisible();
  await verifierAccessibilite(page, 'suppression du compte');

  // « Annuler » : rien n'est envoyé
  const suppressions: string[] = [];
  page.on('request', r => {
    if (r.method() === 'DELETE') suppressions.push(r.url());
  });
  await confirmation.getByRole('button', { name: 'Annuler' }).click();
  await expect(confirmation).toHaveCount(0);
  expect(suppressions).toEqual([]);

  await page.locator('#account-delete-open').click();
  const refus = page.waitForResponse(r => r.url().endsWith('/api/v1/compte/profil/') && r.request().method() === 'DELETE');
  await page.locator('#account-delete-confirm-btn').click();
  expect((await refus).status()).toBe(400);
  await expect(page.locator('#account-delete-error')).toHaveText(
    "Votre compte ne peut pas encore être supprimé. Il reste de l'argent sur votre solde : retirez-le d'abord."
  );
  await verifierAccessibilite(page, 'suppression refusée');

  // Toujours connecté, le compte répond
  expect(await jetons(page)).not.toBeNull();
  await page.reload();
  await expect(page.locator('#space-account')).toBeVisible();
});

test('suppression du compte : acceptée sans argent en jeu, déconnecté, ancienne session refusée', async ({ page }) => {
  const titulaire = telephone(45);
  donnees('compte', titulaire.api);
  await connecter(page, titulaire.saisie);
  await page.goto('/espace/parametres');
  const avant = (await jetons(page))!;

  await page.locator('#account-delete-open').click();
  const suppression = page.waitForResponse(r => r.url().endsWith('/api/v1/compte/profil/') && r.request().method() === 'DELETE');
  await page.locator('#account-delete-confirm-btn').click();
  expect((await suppression).status()).toBe(204);

  await expect(page.getByText('Votre compte a été supprimé.')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(await jetons(page)).toBeNull();
  await expect(page.locator('#space-account')).toHaveCount(0);

  // Les jetons d'avant ne servent plus à rien
  const profil = await page.request.get('/api/v1/compte/profil/', { headers: { Authorization: `Bearer ${avant.access}` } });
  expect(profil.status()).toBe(401);
  const renouvellement = await page.request.post('/api/v1/compte/token/refresh/', { data: { refresh: avant.refresh } });
  expect(renouvellement.status()).toBe(401);

  // L'espace personnel n'est plus accessible sans se reconnecter
  await page.goto('/espace');
  await expect(page.locator('#space-account')).toHaveCount(0);
});
