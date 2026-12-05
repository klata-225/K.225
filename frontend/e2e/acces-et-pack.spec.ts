import { Browser, expect, Page, test } from '@playwright/test';
import {
  connecter,
  choisirOperateur,
  connecterAgent,
  donnees,
  lireApi,
  photo,
  poste,
  repondreConfirmation,
  telephone,
  verifierAccessibilite,
} from './outils';

/**
 * Ce qui se passe autour d'une demande d'accès et d'un pack : refus, demande
 * retirée, accès accordé puis abandonné, pack défait, pack payé puis déposé et
 * rendu au guichet. Les dossiers de départ sont préparés par e2e/donnees.py,
 * chaque décision est prise à l'écran.
 */

const nouvellePage = async (browser: Browser) => (await browser.newContext()).newPage();

/**
 * Dossiers actifs du compte connecté dans cette page, lus directement dans l'API
 * (état du serveur, indépendant de ce que l'écran a chargé).
 */
const dossiersServeur = async (page: Page) =>
  (await lireApi(page, '/api/v1/transaction/transactions/?page=1')).results as Array<Record<string, unknown> & { id: number }>;

/** Requête POST de l'espace vers une action d'un dossier ou d'un pack */
const action = (page: Page, fin: RegExp) =>
  page.waitForResponse(r => fin.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 15_000 });

test.describe('demandes d\'accès', () => {
  test('l\'inventeur refuse l\'accès : la demande disparaît, le propriétaire est prévenu', async ({ browser }) => {
    const proprietaire = telephone(10);
    const inventeur = telephone(11);
    const [dossier] = donnees('demande', proprietaire.api, inventeur.api, 'CNI').dossiers as number[];

    const amadou = await nouvellePage(browser);
    await connecter(amadou, inventeur.saisie);
    await amadou.goto('/espace/demandes');
    await expect(amadou.getByRole('button', { name: 'Refuser' })).toBeVisible();
    await verifierAccessibilite(amadou, 'demande d\'accès');

    const refus = action(amadou, new RegExp(`/transactions/${dossier}/refuser_acces/$`));
    await amadou.getByRole('button', { name: 'Refuser' }).click();
    expect((await refus).status()).toBe(200);
    await expect(amadou.getByText('Personne ne réclame vos pièces pour le moment.')).toBeVisible();
    // Rien n'a été accordé par erreur
    await expect(amadou.getByRole('button', { name: 'Accorder' })).toHaveCount(0);

    const aya = await nouvellePage(browser);
    await connecter(aya, proprietaire.saisie);
    await aya.goto('/espace/pieces-retrouvees');
    const vu = (await dossiersServeur(aya)).find(d => d.id === dossier)!;
    expect(vu.statut_acces).toBe('refuse');
    await expect(aya.getByText('Désolé, la personne qui détient cette pièce indique que ce n\'est pas la vôtre.')).toBeVisible();
    // Ni photo ni paiement proposés après un refus
    await expect(aya.getByRole('button', { name: /Oui, payer/ })).toHaveCount(0);
    await verifierAccessibilite(aya, 'accès refusé');
  });

  test('le propriétaire retire sa demande en attente (confirmation annulée puis acceptée)', async ({ browser }) => {
    const proprietaire = telephone(12);
    const inventeur = telephone(13);
    const [dossier] = donnees('demande', proprietaire.api, inventeur.api, 'CNI').dossiers as number[];

    const aya = await nouvellePage(browser);
    await connecter(aya, proprietaire.saisie);
    await aya.goto('/espace/pieces-retrouvees');
    const retirer = aya.getByRole('button', { name: 'Retirer ma demande' });
    await expect(retirer).toBeVisible();
    await verifierAccessibilite(aya, 'demande en attente');

    // « Annuler » dans la confirmation : rien n'est envoyé
    const envois: string[] = [];
    aya.on('request', r => {
      if (r.method() === 'POST' && r.url().includes('/annuler/')) envois.push(r.url());
    });
    repondreConfirmation(aya, false);
    await retirer.click();
    await expect(retirer).toBeEnabled();
    expect(envois).toEqual([]);

    // Confirmée : la demande est retirée côté serveur
    repondreConfirmation(aya, true);
    const annulation = action(aya, new RegExp(`/transactions/${dossier}/annuler/$`));
    await retirer.click();
    expect((await annulation).ok()).toBe(true);
    await expect(aya.getByText('Demande retirée.')).toBeVisible();
    await expect(retirer).toHaveCount(0);

    // L'inventeur n'a plus rien à décider
    const amadou = await nouvellePage(browser);
    await connecter(amadou, inventeur.saisie);
    await amadou.goto('/espace/demandes');
    await expect(amadou.getByText('Personne ne réclame vos pièces pour le moment.')).toBeVisible();
  });

  test('accès accordé mais non payé : « ce n\'est pas ma pièce » annule le dossier', async ({ browser }) => {
    const proprietaire = telephone(14);
    const inventeur = telephone(15);
    const [dossier] = donnees('demande', proprietaire.api, inventeur.api, 'CNI', 'accorde').dossiers as number[];

    const aya = await nouvellePage(browser);
    await connecter(aya, proprietaire.saisie);
    await aya.goto('/espace/pieces-retrouvees');
    await expect(aya.getByRole('button', { name: /Oui, payer/ })).toBeVisible();

    repondreConfirmation(aya, true);
    const annulation = action(aya, new RegExp(`/transactions/${dossier}/annuler/$`));
    await aya.getByRole('button', { name: 'Ce n\'est pas ma pièce, retirer ma demande' }).click();
    expect((await annulation).ok()).toBe(true);
    await expect(aya.getByText('Demande retirée.')).toBeVisible();
    await expect(aya.getByRole('button', { name: /Oui, payer/ })).toHaveCount(0);
    // Le dossier n'est plus actif (la liste ne montre que les dossiers actifs) : plus rien à payer
    expect((await dossiersServeur(aya)).map(d => d.id)).not.toContain(dossier);
  });
});

test.describe('pack', () => {
  test('pack créé puis défait : chaque pièce revient à son tarif, l\'offre est de nouveau proposée', async ({ browser }) => {
    const proprietaire = telephone(16);
    const inventeur = telephone(17);
    const { lot, dossiers } = donnees('lot', proprietaire.api, inventeur.api, 'CNI,PERMIS,PASSEPORT') as { lot: number; dossiers: number[] };

    const aya = await nouvellePage(browser);
    await connecter(aya, proprietaire.saisie);
    await aya.goto('/espace/pieces-retrouvees');
    // Dans le pack : 10 500 répartis sur les trois pièces (2 500 + 2 500 + 5 500)
    const enPack = (await dossiersServeur(aya)).filter(d => dossiers.includes(d.id));
    expect(enPack.reduce((s, d) => s + Number(d.montant_recompense), 0)).toBe(10500);
    const defaire = aya.getByRole('button', { name: 'Défaire le pack' });
    await expect(defaire).toHaveCount(3);
    await expect(aya.getByRole('button', { name: /Oui, payer/ })).toHaveCount(0);
    await verifierAccessibilite(aya, 'pack en attente');

    // Confirmation refusée : le pack reste
    const envois: string[] = [];
    aya.on('request', r => {
      if (r.method() === 'POST' && r.url().includes('/dissoudre/')) envois.push(r.url());
    });
    repondreConfirmation(aya, false);
    await defaire.first().click();
    await expect(defaire).toHaveCount(3);
    expect(envois).toEqual([]);

    // Confirmée : pack dissous côté serveur
    repondreConfirmation(aya, true);
    const dissolution = action(aya, new RegExp(`/packs/${lot}/dissoudre/$`));
    await defaire.first().click();
    expect((await dissolution).ok()).toBe(true);
    await expect(aya.getByText('Pack défait : chaque pièce se paie maintenant séparément.')).toBeVisible();
    const unitaires = (await dossiersServeur(aya)).filter(d => dossiers.includes(d.id));
<<<<<<< Updated upstream
    expect(unitaires.map(d => Number(d.montant_recompense)).sort((a, b) => a - b)).toEqual([3000, 7000, 10000]);
=======
    expect(unitaires.map(d => Number(d.montant_recompense)).sort((a, b) => a - b)).toEqual([3000, 3000, 7000]);
>>>>>>> Stashed changes
    expect(unitaires.every(d => !d.lot)).toBe(true);

    await expect(defaire).toHaveCount(0);
    await expect(aya.getByRole('button', { name: /Oui, payer/ })).toHaveCount(3);
    // Les trois pièces restent éligibles : l'offre de pack revient
    await expect(aya.getByText('Vos 3 pièces ensemble')).toBeVisible();
  });

  test('pack payé, les trois pièces déposées puis rendues : l\'inventeur reçoit 8 400 F', async ({ browser }) => {
    test.setTimeout(300_000);
    const proprietaire = telephone(18);
    const inventeur = telephone(19);
    const agentTel = telephone(20);
    donnees('pack', proprietaire.api, inventeur.api, 'CNI,PERMIS,PASSEPORT');
    const { libelle, matricule } = donnees('agent', agentTel.api, poste(1)) as { libelle: string; matricule: string };

    // 1. Aya paie le pack
    const aya = await nouvellePage(browser);
    await connecter(aya, proprietaire.saisie);
    await aya.goto('/espace/pieces-retrouvees');
    const offre = aya.locator('div').filter({ has: aya.getByText('Vos 3 pièces ensemble') }).last();
    await offre.getByRole('button', { name: /Payer le pack/ }).click();
    await choisirOperateur(aya, 'MTN MoMo');
    await aya.locator('#confirm-pack-payment-btn').click();
    await expect(aya.getByText(/Pack payé/)).toBeVisible();

    // 2. Amadou voit un code de dépôt par pièce
    const amadou = await nouvellePage(browser);
    await connecter(amadou, inventeur.saisie);
    await amadou.goto('/espace');
    const codesDepot = amadou.locator('p:text("Code à donner à l\'agent") + p');
    await expect(codesDepot).toHaveCount(3);
    const depots = (await codesDepot.allTextContents()).map(c => c.trim());
    expect(new Set(depots).size).toBe(3);
    for (const code of depots) expect(code).toMatch(/^DEP-\d{6}$/);

    // 3. L'agent enregistre les trois dépôts
    const agent = await nouvellePage(browser);
    await connecterAgent(agent, matricule);
    for (const code of depots) {
      await agent.goto('/commissariat');
      await agent.getByRole('button', { name: /Enregistrer un dépôt/ }).first().click();
      await agent.locator('#depot-code').fill(code);
      await agent.locator('#depot-search-btn').click();
      await agent.locator('#depot-depositor-id').fill('C00214578991');
      await agent.locator('#depot-photo').setInputFiles(photo('depot.png'));
      await agent.locator('#depot-check-identity').check();
      await agent.locator('#depot-check-document').check();
      await agent.locator('#depot-submit-btn').click();
      await expect(agent.getByText('Dépôt enregistré')).toBeVisible();
    }

    // 4. Aya voit trois codes de retrait, au poste de l'agent
    await aya.goto('/espace');
    const codesRetrait = aya.locator('p:text("Allez la chercher avec ce code :") + p');
    await expect(codesRetrait).toHaveCount(3);
    const retraits = (await codesRetrait.allTextContents()).map(c => c.trim());
    for (const code of retraits) expect(code).toMatch(/^RET-\d{6}$/);
    await expect(aya.getByText(libelle).first()).toBeVisible();

    // 5. Au guichet, chaque pièce est rendue avec la décharge signée par Aya
    for (const code of retraits) {
      await agent.goto('/commissariat');
      await agent.getByRole('button', { name: /Remettre une pièce/ }).first().click();
      await agent.locator('#guichet-code').fill(code);
      await agent.getByRole('button', { name: /Vérifier le code/ }).click();
      await agent.locator('#guichet-owner-id').fill('C0092482');
      await agent.getByText('La personne présente correspond aux informations du dossier.').click();
      await agent.getByRole('button', { name: /Afficher le code de décharge/ }).click();
      const lien = (await agent.locator('#signature-qr p.font-mono').textContent())!.trim();
      await aya.goto(lien.replace(/^https?:\/\/[^/]+/, ''));
      await expect(aya.getByText(/Décharge signée/)).toBeVisible();
      await expect(agent.getByText('Décharge signée par le propriétaire')).toBeVisible({ timeout: 20_000 });
      await agent.getByRole('button', { name: 'Confirmer la remise' }).click();
      await expect(agent.getByText('Restitution Clôturée')).toBeVisible();
    }

    // 6. Toutes rendues : la part de l'inventeur dans le pack (80 % de 10 500, soit 8 400 F) est sur son solde
    await amadou.goto('/espace/argent');
    expect(Number((await lireApi(amadou, '/api/v1/transaction/portefeuille/')).disponible)).toBe(8400);
    await expect(amadou.getByText(/8[\s\u202f\u00a0]400 F/).first()).toBeVisible();
    await verifierAccessibilite(amadou, 'portefeuille');
  });
});
