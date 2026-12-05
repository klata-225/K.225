import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, Page, Request, test } from '@playwright/test';
import { accepterConditions, choisirOperateur, inscrire, photo, saisirCode } from './outils';

/**
 * Grille financière : prix lus dans l'API (et non la valeur de repli de data.ts),
 * attestation d'identité et carte grise (immatriculation obligatoire), pack
 * multi-documents proposé au propriétaire seulement s'il fait économiser.
 *
 * Les données sont préparées dans la base du backend de test par e2e/donnees.py.
 */

/** Exécute e2e/donnees.py avec le Python du backend ; renvoie son JSON */
function donnees(...args: string[]) {
  const script = path.join(test.info().project.testDir, 'donnees.py');
  const sortie = execFileSync(process.env.E2E_PYTHON ?? 'python', [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  return JSON.parse(sortie.trim().split('\n').pop()!);
}

/** Montant tel que l'affiche fr-FR (« 12 340 », espace insécable fine) */
const montant = (n: number) => new RegExp(`(^|[^0-9])${n.toLocaleString('fr-FR').replace(/\s/g, '[\\s\\u202f\\u00a0]')}([^0-9]|$)`);

/** Pourcentage tel que l'affichent les cartes tarifaires (« 85 % »), sans confondre 5 % et 85 % */
const pourcent = (n: number) => new RegExp(`(^|[^0-9])${n}[\\s\\u00a0]%`);

/** Numéros uniques par passage : +225 01 kpppppp0, affichés « 01 kp pp pp p0 » */
const passage = String(Date.now() % 1_000_000).padStart(6, '0');
const telephone = (k: number) => {
  const chiffres = `01${k}${passage}0`;
  return { api: `+225${chiffres}`, saisie: chiffres.replace(/(\d\d)(?=\d)/g, '$1 ') };
};
const nomEnLettres = passage.replace(/\d/g, c => 'abcdefghij'[Number(c)]);

/** Connexion par SMS d'un compte déjà créé */
async function connecter(page: Page, saisie: string) {
  await page.goto('/');
  await accepterConditions(page);
  await page.locator('#nav-auth-menu-btn').click();
  await page.locator('#nav-auth-login-btn').click();
  await page.locator('#auth-phone').fill(saisie);
  await page.locator('#submit-phone-btn').click();
  await saisirCode(page);
  await expect(page.locator('#otp-auth-modal')).toBeHidden();
}

/** Propositions de pack reçues par l'espace personnel */
const propositions = (page: Page) =>
  page.waitForResponse(r => r.url().includes('/api/v1/transaction/packs/propositions/') && r.ok());

test.describe('grille financière', () => {
  test('les prix affichés viennent de l\'API : 6 types, le pack, sans défilement horizontal à 390 px', async ({ page }) => {
    // Tarifs changés en base : le site doit montrer ceux-là, pas la grille de repli
    const avantCni = donnees('tarif', 'CNI', '5000', '500', '250');
    const avantCarte = donnees('tarif', 'CARTE_BANCAIRE', '12000', '600', '1200');
    try {
      expect(avantCni).toEqual({ recompense: 3000, police: 300, commission: 200 });
      expect(avantCarte).toEqual({ recompense: 10000, police: 1000, commission: 1000 });
      await page.setViewportSize({ width: 390, height: 844 });
      const types = page.waitForResponse(r => r.url().includes('/api/v1/document/types/') && r.ok());
      await page.goto('/tarifs');
      await accepterConditions(page);
      await types;

      const cartes = page.locator('#pricing-cards-container > li');
      // Carte bancaire seule à 12 000 : 85 % inventeur, 5 % commissariat, 10 % KLATA
      const bancaire = cartes.filter({ hasText: 'Carte bancaire' });
      await expect(bancaire).toContainText(montant(12000));
      await expect(bancaire).not.toContainText('Passeport');
<<<<<<< Updated upstream
      for (const n of [10340, 1100, 900]) await expect(bancaire).toContainText(montant(n));
      // CNI seule à 5 200 ; l'attestation reste à 3 000
=======
      for (const p of [85, 5, 10]) await expect(bancaire).toContainText(pourcent(p));
      // CNI seule à 5 000 (85 / 10 / 5) ; l'attestation reste à 3 000
>>>>>>> Stashed changes
      const cni = cartes.filter({ hasText: "Carte d'identité" });
      await expect(cni).toContainText(montant(5000));
      for (const p of [85, 10, 5]) await expect(cni).toContainText(pourcent(p));
      await expect(cni).not.toContainText('Attestation');
      await expect(cartes.filter({ hasText: "Attestation d'identité" })).toContainText(montant(3000));
<<<<<<< Updated upstream
      // Les autres paliers : permis et carte grise à 7 000, passeport à 10 000
=======
      // Les autres paliers : permis et carte grise à 7 000 (79 / 11 / 10, 5 500 dans un pack), passeport à 10 000
>>>>>>> Stashed changes
      const permis = cartes.filter({ hasText: 'Permis de conduire' });
      await expect(permis).toContainText('Carte grise');
      await expect(permis).toContainText(montant(7000));
      for (const p of [79, 11, 10]) await expect(permis).toContainText(pourcent(p));
      await expect(permis).toContainText(/5[\s\u202f\u00a0]500 FCFA dans un pack/);
      await expect(cartes.filter({ hasText: 'Passeport' })).toContainText(montant(10000));

      // Les 6 types, chacun une seule fois
      const noms = await page.locator('#pricing-cards-container h3').allTextContents();
      expect(noms.sort()).toEqual(
        ["Attestation d'identité", 'Carte bancaire', "Carte d'identité", 'Carte grise', 'Passeport', 'Permis de conduire'].sort()
      );

      // Le pack : au plus 15 000, 80 % inventeur, 10 % commissariat, 10 % KLATA
      const pack = page.locator('#pricing-pack-card');
      await expect(pack).toContainText(montant(15000));
      await expect(pack).toContainText('au plus');
      for (const p of [80, 10]) await expect(pack).toContainText(pourcent(p));

      // Pas de défilement horizontal sur un téléphone
      const deborde = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await deborde()).toBeLessThanOrEqual(0);

      // Accueil : la FAQ suit le tarif CNI de l'API
      await page.goto('/');
      await page.getByRole('button', { name: 'Comment la récompense est-elle calculée ?' }).click();
      await expect(page.getByText(/5[\s\u202f\u00a0]000 FCFA pour une CNI, dont 85 %/)).toBeVisible();
      expect(await deborde()).toBeLessThanOrEqual(0);

      // À propos : la liste des tarifs aussi
      await page.goto('/a-propos');
      await expect(page.locator('dd').filter({ hasText: montant(12000) }).first()).toBeVisible();
      expect(await deborde()).toBeLessThanOrEqual(0);
    } finally {
      donnees('tarif', 'CNI', String(avantCni.recompense), String(avantCni.police), String(avantCni.commission));
      donnees('tarif', 'CARTE_BANCAIRE', String(avantCarte.recompense), String(avantCarte.police), String(avantCarte.commission));
    }
  });

  test('perte d\'une attestation d\'identité et d\'une carte grise, immatriculation exigée', async ({ page }) => {
    const envois: Request[] = [];
    page.on('request', r => {
      if (r.method() === 'POST' && /\/api\/v1\/document\/pertes\/$/.test(r.url())) envois.push(r);
    });
    // Déclaration faite depuis un compte : le quota des déclarations anonymes
    // (5 par heure et par adresse) reste aux autres fichiers de la suite
    const proprietaire = telephone(9);
    donnees('compte', proprietaire.api);
    await connecter(page, proprietaire.saisie);
    await page.goto('/declarer/perte');

    // Attestation et carte grise, sans la CNI cochée d'office
    await page.getByRole('checkbox', { name: "Attestation d'identité" }).click();
    await page.getByRole('checkbox', { name: 'Carte grise' }).click();
    await page.getByRole('checkbox', { name: "Carte d'identité" }).click();
    await expect(page.getByRole('checkbox', { name: "Carte d'identité" })).not.toBeChecked();
    await page.locator('#submit-declaration-btn').click();

    // Noms différents sur les deux pièces
    const memeNom = page.getByRole('checkbox', { name: 'Le même nom figure sur tous mes documents' });
    if (await memeNom.isChecked()) await memeNom.click();

    // Attestation : les mêmes champs que la CNI (naissance obligatoire)
    await page.getByRole('tab', { name: /Attestation/ }).click();
    await page.locator('#attestation-ownerName').fill(`Kouamé Aya K${nomEnLettres}`);
    await expect(page.locator('#attestation-birthDate')).toBeVisible();
    await expect(page.locator('#attestation-birthPlace')).toBeVisible();
    await page.locator('#attestation-birthDate').fill('1994-03-02');
    await page.locator('#attestation-birthPlace').fill('Bouaké');
    await page.locator('#attestation-birthPlace').press('Tab');
    await page.locator('#attestation-documentNumber').fill('ATT-2024-001');

    // Carte grise sans immatriculation : bloquée, erreur sous le champ, rien envoyé
    await page.getByRole('tab', { name: /Carte grise/ }).click();
    await expect(page.locator('#carte-grise-birthDate')).toHaveCount(0);
    await page.locator('#carte-grise-ownerName').fill(`Kouamé Aya K${nomEnLettres}`);
    await page.locator('#submit-declaration-btn').click();
    await expect(page.locator('#carte-grise-documentNumber-error')).toContainText("numéro d'immatriculation");
    await expect(page.locator('#decl-place')).toHaveCount(0);

    // Avec l'immatriculation : étape suivante puis envoi
    await page.locator('#carte-grise-documentNumber').fill('1234 AB 01');
    await page.locator('#submit-declaration-btn').click();
    await page.locator('#decl-place').fill('Cocody, Riviera 3');
    await expect(page.locator('#decl-phone')).toHaveValue(/\d/);

    // Le serveur exige aussi l'immatriculation : une requête sans elle est refusée,
    // et le message s'affiche sous le champ
    await page.route('**/api/v1/document/pertes/', async route => {
      const corps = route.request().postDataJSON();
      if (route.request().method() !== 'POST' || corps.type_document !== 'carte-grise') return route.continue();
      await route.continue({ postData: JSON.stringify({ ...corps, numero_document: '' }) });
    });
    await page.locator('#submit-declaration-btn').click();
    await expect(page.locator('#carte-grise-documentNumber-error')).toContainText(/immatriculation/);
    await page.unroute('**/api/v1/document/pertes/');

    // Nouvel envoi, cette fois complet
    await page.locator('#submit-declaration-btn').click();
    await page.locator('#submit-declaration-btn').click();
    await expect(page.locator('#declaration-success')).toBeVisible();

    const reussis = [];
    for (const r of envois) if ((await r.response())?.status() === 201) reussis.push(r.postDataJSON());
    const attestation = reussis.find(c => c.type_document === 'attestation');
    const carteGrise = reussis.find(c => c.type_document === 'carte-grise');
    expect(attestation, 'attestation enregistrée').toBeTruthy();
    expect(attestation.date_naissance).toBe('1994-03-02');
    expect(attestation.lieu_naissance).toBe('Bouaké');
    expect(carteGrise, 'carte grise enregistrée').toBeTruthy();
    expect(carteGrise.numero_document).toBe('1234 AB 01');
    // Une seule attestation et une seule carte grise enregistrées (pas de doublon après l'erreur)
    expect(reussis).toHaveLength(2);
  });

  test('« j\'ai trouvé » une carte grise : bloqué sans immatriculation, accepté avec', async ({ page }) => {
    await page.goto('/');
    await accepterConditions(page);
    await page.locator('#nav-auth-menu-btn').click();
    await page.locator('#nav-auth-register-btn').click();
    await inscrire(page, 'Amadou', 'Diallo', telephone(1).saisie);

    await page.goto('/declarer/trouvaille');
    await page.getByRole('checkbox', { name: 'Carte grise' }).click();
    await page.getByRole('checkbox', { name: "Carte d'identité" }).click();
    await page.locator('#submit-declaration-btn').click();

    await page.locator('#document-recto-uploader').setInputFiles(photo('cg-recto.png'));
    await page.locator('#document-verso-uploader').setInputFiles(photo('cg-verso.png'));
    await page.locator('#found-owner-name').fill(`Kouassi Jean K${nomEnLettres}`);

    // Sans immatriculation : bloqué à cette étape, erreur sous le champ
    const plaque = page.getByLabel(/Numéro d'immatriculation/);
    await expect(plaque).toBeVisible();
    await page.locator('#submit-declaration-btn').click();
    await expect(page.locator('#found-plate-error')).toContainText("numéro d'immatriculation");
    await expect(page.locator('#decl-date')).toHaveCount(0);

    await plaque.fill('5678 CD 01');
    await page.locator('#submit-declaration-btn').click();
    await page.locator('#decl-date').fill(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
    await page.locator('#decl-place').fill('Yopougon, Siporex');
    await page.locator('#decl-description').fill('Trouvée sur le parking.');
    await page.locator('#submit-declaration-btn').click();

    // Le serveur refuse une découverte de carte grise sans numéro : message sous le champ
    const vide = (corps: string) => corps.replace(/name="numero_document"\r\n\r\n[^\r]*\r\n/, 'name="numero_document"\r\n\r\n\r\n');
    await page.route('**/api/v1/document/decouvertes/', async route => {
      const requete = route.request();
      if (requete.method() !== 'POST') return route.continue();
      const corps = requete.postDataBuffer()!.toString('latin1');
      if (!corps.includes('name="numero_document"')) throw new Error('Champ numero_document absent de l\'envoi');
      await route.continue({ postData: Buffer.from(vide(corps), 'latin1') });
    });
    const refus = page.waitForResponse(r => r.url().endsWith('/api/v1/document/decouvertes/') && r.request().method() === 'POST');
    await choisirOperateur(page);
    await page.locator('#confirm-fee-payment-btn').click();
    expect((await refus).status()).toBe(400);
    await expect(page.locator('#found-plate-error')).toContainText(/immatriculation/);
    await page.unroute('**/api/v1/document/decouvertes/');

    // Avec l'immatriculation : acceptée, numéro envoyé, annonce activée
    await expect(plaque).toHaveValue('5678 CD 01');
    await page.locator('#submit-declaration-btn').click();
    await page.locator('#submit-declaration-btn').click();
    const accepte = page.waitForResponse(r => r.url().endsWith('/api/v1/document/decouvertes/') && r.request().method() === 'POST');
    await choisirOperateur(page);
    await page.locator('#confirm-fee-payment-btn').click();
    const reponse = await accepte;
    expect(reponse.status()).toBe(201);
    const decouverte = await reponse.json();
    expect(decouverte.numero_document).toBe('5678 CD 01');
    await expect(page.getByText('Annonce activée')).toBeVisible();
  });

<<<<<<< Updated upstream
  test('pack : proposé pour une CNI, un permis et un passeport (15 000 au lieu de 20 000), jamais pour 3 CNI', async ({ page, browser }) => {
    // Une CNI, un permis et un passeport trouvés par la même personne : 20 000 à l'unité, pack avantageux
    const proprietaire = telephone(2);
    const eligible = donnees('pack', proprietaire.api, telephone(3).api, 'CNI,PERMIS,PASSEPORT').dossiers as number[];
    // 3 CNI trouvées par la même personne : 9 000 à l'unité, pas de pack
=======
  test('pack : proposé pour 2 CNI + 1 permis (10 500 au lieu de 13 000), jamais pour une pièce seule', async ({ page, browser }) => {
    // 2 CNI + 1 permis trouvés par la même personne : 13 000 à l'unité, 2 500 + 2 500 + 5 500 en pack
    const proprietaire = telephone(2);
    const eligible = donnees('pack', proprietaire.api, telephone(3).api, 'CNI,CNI,PERMIS').dossiers as number[];
    // Une seule CNI : en dessous du minimum de 2 pièces, pas de pack
>>>>>>> Stashed changes
    const autre = telephone(7);
    const seule = donnees('pack', autre.api, telephone(8).api, 'CNI').dossiers as number[];

    // Le propriétaire de la CNI seule ne voit aucune offre, et le serveur refuse le pack
    const pageSeule = await (await browser.newContext()).newPage();
    const aucune = propositions(pageSeule);
    await connecter(pageSeule, autre.saisie);
    await pageSeule.goto('/espace/pieces-retrouvees');
    expect(await (await aucune).json()).toEqual([]);
    await expect(pageSeule.getByRole('button', { name: /Oui, payer/ }).first()).toBeVisible();
    await expect(pageSeule.getByText(/pièces ensemble/)).toHaveCount(0);
    await expect(pageSeule.getByRole('button', { name: /Payer le pack/ })).toHaveCount(0);
    const jeton = await pageSeule.evaluate(() => JSON.parse(localStorage.getItem('klata.jetons')!).access);
    const refus = await pageSeule.request.post('/api/v1/transaction/packs/', {
      data: { dossiers: seule },
      headers: { Authorization: `Bearer ${jeton}` },
    });
    expect(refus.status()).toBe(400);
    expect(await refus.text()).toContain("Le pack s'applique à partir de 2 pièces");

    // Le propriétaire des 2 CNI + 1 permis voit une offre, au bon montant
    const offres = propositions(page);
    await connecter(page, proprietaire.saisie);
    await page.goto('/espace/pieces-retrouvees');
    const liste = await (await offres).json();
    expect(liste).toHaveLength(1);
    expect([...liste[0].dossiers].sort()).toEqual([...eligible].sort());
<<<<<<< Updated upstream
    expect(liste[0].montant_pack).toBe(15000);
    expect(liste[0].montant_unitaire_total).toBe(20000);
    await expect(page.getByText(/Vos \d pièces ensemble/)).toHaveCount(1);
    const offre = page.locator('div').filter({ has: page.getByText('Vos 3 pièces ensemble') }).last();
    await expect(offre).toContainText(montant(15000));
    await expect(offre).toContainText(montant(20000));
=======
    expect(liste[0].montant_pack).toBe(10500);
    expect(liste[0].montant_unitaire_total).toBe(13000);
    await expect(page.getByText(/Vos \d pièces ensemble/)).toHaveCount(1);
    const offre = page.locator('div').filter({ has: page.getByText('Vos 3 pièces ensemble') }).last();
    await expect(offre).toContainText(montant(10500));
    await expect(offre).toContainText(montant(13000));
>>>>>>> Stashed changes

    // Il choisit le pack : créé à 10 500 (8 400 / 1 050 / 1 050), puis payé (paiement simulé)
    const creation = page.waitForResponse(r => /\/api\/v1\/transaction\/packs\/$/.test(r.url()) && r.request().method() === 'POST');
    await offre.getByRole('button', { name: /Payer le pack/ }).click();
    await choisirOperateur(page, 'Orange Money');
    await page.locator('#confirm-pack-payment-btn').click();
    const lot = await (await creation).json();
    expect(Number(lot.montant_recompense)).toBe(10500);
    expect(Number(lot.montant_inventeur)).toBe(8400);
    expect(Number(lot.part_police)).toBe(1050);
    expect(Number(lot.commission_klata)).toBe(1050);
    await expect(page.getByText(/Pack payé/)).toBeVisible();
    await expect(page.getByText('Vos 3 pièces ensemble')).toHaveCount(0);
  });

  test('pack avec pourboire : 10 500 + 2 000 = 12 500, le pourboire va à l\'inventeur', async ({ page }) => {
    const proprietaire = telephone(5);
    const dossiers = donnees('pack', proprietaire.api, telephone(6).api, 'CNI,PERMIS,PASSEPORT', '2000').dossiers as number[];

    const offres = propositions(page);
    await connecter(page, proprietaire.saisie);
    await page.goto('/espace/pieces-retrouvees');
    const [proposition] = await (await offres).json();
    expect([...proposition.dossiers].sort()).toEqual([...dossiers].sort());
    expect(proposition.montant_pack).toBe(12500);
    expect(proposition.pourboires).toBe(2000);

    const offre = page.locator('div').filter({ has: page.getByText('Vos 3 pièces ensemble') }).last();
<<<<<<< Updated upstream
    await expect(offre).toContainText(montant(17000));
    await expect(offre).toContainText(montant(22000));
=======
    await expect(offre).toContainText(montant(12500));
    await expect(offre).toContainText(montant(15000));
>>>>>>> Stashed changes
    await expect(offre).toContainText(/pourboire de 2[\s\u202f\u00a0]000 FCFA compris/);

    const creation = page.waitForResponse(r => /\/api\/v1\/transaction\/packs\/$/.test(r.url()) && r.request().method() === 'POST');
    await offre.getByRole('button', { name: /Payer le pack/ }).click();
    await choisirOperateur(page, 'Orange Money');
    await page.locator('#confirm-pack-payment-btn').click();
    const lot = await (await creation).json();
    expect(Number(lot.montant_recompense)).toBe(12500);
    expect(Number(lot.montant_inventeur)).toBe(10400);
    expect(Number(lot.part_police)).toBe(1050);
    expect(Number(lot.commission_klata)).toBe(1050);
    await expect(page.getByText(/Pack payé/)).toBeVisible();
  });
});
