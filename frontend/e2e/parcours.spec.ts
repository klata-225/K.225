import { expect, Page, Response, test } from '@playwright/test';
import { accepterConditions, choisirOperateur, donnees, inscrire, photo, saisirCode, verifierAccessibilite } from './outils';

/**
 * Parcours complet d'une pièce, à l'écran, avec trois personnes dans trois
 * navigateurs : Amadou trouve la carte, Aya l'a perdue, l'agent du 12e
 * arrondissement la reçoit puis la rend.
 */

/** Numéro de la carte trouvée, et ce qu'en voit la propriétaire avant de payer */
const NUMERO = 'C01234567890';
const NUMERO_MASQUE = '•••••••••890';

/** Date AAAA-MM-JJ décalée de quelques jours (Africa/Abidjan = UTC, sans heure d'été) */
const jour = (decalage: number) => new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
/** Découverte trois jours avant le dépôt : les deux dates ne se confondent pas dans le registre */
const DATE_DECOUVERTE = jour(-3);
const enFrancais = (iso: string) => iso.split('-').reverse().join('/');

/** Jour férié créé par e2e/backend.py : le prochain jour de semaine après aujourd'hui */
const JOUR_FERIE = (() => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
})();

/** Prochaine liste des dossiers reçue par la page (espace personnel) */
const listeDossiers = (page: Page) =>
  page.waitForResponse(
    r => /\/api\/v1\/transaction\/transactions\/\?/.test(r.url()) && r.request().method() === 'GET' && r.ok()
  );

/** Ce que l'API montre de la pièce trouvée dans cette liste, et la réponse brute */
async function pieceTrouvee(reponse: Promise<Response>) {
  const corps = await (await reponse).json();
  const dossier = corps.results.find((d: { declaration_decouverte_detail?: unknown }) => d.declaration_decouverte_detail);
  expect(dossier, 'un dossier avec la pièce trouvée').toBeTruthy();
  return { piece: dossier.declaration_decouverte_detail, brut: JSON.stringify(corps) };
}

/** Les photos ne sont servies que par lien signé et temporaire : /api/v1/fichiers/<jeton>/ */
const LIEN_SIGNE = /\/api\/v1\/fichiers\/[^/]+\/$/;
const jetonDu = (url: string) => new URL(url).pathname.split('/').filter(Boolean).pop()!;

/** Chemin du fichier dans un lien signé (/api/v1/fichiers/<jeton>/) */
const fichierDuLien = (lien: string) =>
  JSON.parse(Buffer.from(lien.split('/fichiers/')[1].split(':')[0], 'base64url').toString()).f as string;

test('une pièce trouvée, réclamée, payée, déposée puis rendue', async ({ browser }) => {
  // Identités propres à chaque passage : le backend de test est partagé entre les
  // répétitions (--repeat-each), un passage ne doit pas retrouver la pièce du précédent
  const passage = String(Date.now() % 1_000_000).padStart(6, '0');
  const telAmadou = `01 01 ${passage.slice(0, 2)} ${passage.slice(2, 4)} ${passage.slice(4)}`;
  const telAya = `07 07 ${passage.slice(0, 2)} ${passage.slice(2, 4)} ${passage.slice(4)}`;
  // Le nom n'admet que des lettres : chiffres du passage traduits en lettres
  const marque = passage.replace(/\d/g, c => 'abcdefghij'[Number(c)]);
  const nomSurPiece = `Kouame Konan Yao K${marque}`;
  const nomDeclare = `Kouamé Konan Yao K${marque}`;
  const amadou = await (await browser.newContext()).newPage();
  const aya = await (await browser.newContext()).newPage();
  const agent = await (await browser.newContext()).newPage();

  // 1. Amadou s'inscrit puis déclare la carte trouvée et paie les frais d'annonce
  await amadou.goto('/');
  await accepterConditions(amadou);
  await amadou.locator('#nav-auth-menu-btn').click();
  await amadou.locator('#nav-auth-register-btn').click();
  await inscrire(amadou, 'Amadou', 'Diallo', telAmadou);
  await expect(amadou).toHaveURL(/\/espace$/);
  await verifierAccessibilite(amadou, 'espace personnel');

  // Le formulaire web ne demande pas le numéro de la pièce trouvée ; l'API l'accepte
  // (autres clients). On l'ajoute à l'envoi pour vérifier plus loin qu'il reste masqué
  // à la propriétaire jusqu'au paiement.
  await amadou.route('**/api/v1/document/decouvertes/', async route => {
    const requete = route.request();
    if (requete.method() !== 'POST') return route.continue();
    const vide = 'name="numero_document"\r\n\r\n\r\n';
    const corps = requete.postDataBuffer()!.toString('latin1');
    if (!corps.includes(vide)) throw new Error("Champ numero_document introuvable dans l'envoi de la déclaration");
    await route.continue({
      postData: Buffer.from(corps.replace(vide, `name="numero_document"\r\n\r\n${NUMERO}\r\n`), 'latin1'),
    });
  });

  await amadou.goto('/declarer/trouvaille');
  await amadou.locator('#submit-declaration-btn').click();
  await amadou.locator('#document-recto-uploader').setInputFiles(photo('carte-recto.png'));
  await amadou.locator('#document-verso-uploader').setInputFiles(photo('carte-verso.png'));
  await amadou.locator('#found-owner-name').fill(nomSurPiece);
  await amadou.locator('#submit-declaration-btn').click();
  await amadou.locator('#decl-date').fill(DATE_DECOUVERTE);
  await amadou.locator('#decl-place').fill('Plateau, gare Sotra');
  await amadou.locator('#decl-description').fill("Trouvée devant l'arrêt de bus.");
  await amadou.locator('#submit-declaration-btn').click();
  // La déclaration part avec le paiement des frais d'annonce
  const declaration = amadou.waitForResponse(
    r => r.url().endsWith('/api/v1/document/decouvertes/') && r.request().method() === 'POST'
  );
  await choisirOperateur(amadou);
  await amadou.locator('#confirm-fee-payment-btn').click();
  expect((await (await declaration).json()).numero_document).toBe(NUMERO);
  await amadou.unroute('**/api/v1/document/decouvertes/');
  await expect(amadou.getByText('Annonce activée')).toBeVisible();

  // 2. Aya, sans compte, déclare sa perte : la carte est retrouvée aussitôt
  await aya.goto('/declarer/perte');
  await accepterConditions(aya);
  await aya.locator('#submit-declaration-btn').click();
  await aya.locator('#cni-ownerName').fill(nomDeclare);
  await aya.locator('#cni-birthDate').fill('1994-03-02');
  await aya.locator('#cni-birthPlace').fill('Bouaké');
  await aya.locator('#submit-declaration-btn').click();
  await aya.locator('#decl-place').fill('Plateau');
  await aya.locator('#decl-phone').fill(telAya);
  await aya.locator('#submit-declaration-btn').click();
  await expect(aya.getByText('Votre pièce a été déclarée trouvée')).toBeVisible();
  const numeroSuivi = (await aya.locator('#tracking-refs strong').textContent())!.trim();
  expect(numeroSuivi).toMatch(/^PER-[A-Z2-9]{6}$/);

  // Suivi sans compte, depuis un autre navigateur
  const visiteur = await (await browser.newContext()).newPage();
  await visiteur.goto('/suivi');
  await accepterConditions(visiteur);
  await visiteur.locator('#track-ref').fill(numeroSuivi);
  await visiteur.locator('#track-phone').fill(telAya);
  await visiteur.getByRole('button', { name: 'Suivre ma déclaration' }).click();
  await expect(visiteur.getByText('Une pièce trouvée correspond à votre déclaration.')).toBeVisible();

  // 3. Elle la réclame : inscription avec le même numéro, puis demande envoyée
  await aya.getByRole('button', { name: /m'inscrire pour la récupérer/ }).click();
  await inscrire(aya, 'Aya', 'Kouamé', telAya);
  await expect(aya.getByText(/Demande envoyée/)).toBeVisible();
  await expect(aya).toHaveURL(/\/espace\/pieces-retrouvees$/);

  // 4. Amadou reçoit la demande (notification) et accorde l'accès
  const dossiersAmadou = listeDossiers(amadou);
  await amadou.goto('/espace/demandes');
  // Celle qui a trouvé la pièce voit les photos d'origine et le numéro complet
  const { piece: original } = await pieceTrouvee(dossiersAmadou);
  expect(original.numero_document).toBe(NUMERO);
  for (const url of [original.photo_document, original.photo_document_verso]) {
    expect(url).toMatch(LIEN_SIGNE);
  }
  await amadou.getByRole('button', { name: 'Accorder' }).click();
  await expect(amadou.getByText('Personne ne réclame vos pièces pour le moment.')).toBeVisible();

  // 5. Aya voit la pièce et paie la récompense, avec un pourboire
  const avantPaiement = listeDossiers(aya);
  await aya.goto('/espace/pieces-retrouvees');

  // Avant paiement, l'API ne lui donne ni le numéro complet ni l'adresse des photos
  // d'origine : seulement la fin du numéro et un aperçu flouté (autre lien signé)
  const { piece: vueAvant, brut: brutAvant } = await pieceTrouvee(avantPaiement);
  expect(vueAvant.numero_document).toBe(NUMERO_MASQUE);
  expect(brutAvant).not.toContain(NUMERO);
  for (const url of [vueAvant.photo_document, vueAvant.photo_document_verso]) {
    expect(url).toMatch(LIEN_SIGNE);
  }
  for (const url of [original.photo_document, original.photo_document_verso]) {
    expect(brutAvant).not.toContain(jetonDu(url));
  }
  // L'aperçu existe vraiment : la personne ne voit pas une image cassée
  const imageApercu = await aya.request.get(vueAvant.photo_document);
  expect(imageApercu.status()).toBe(200);
  expect(imageApercu.headers()['content-type']).toBe('image/jpeg');
  await expect(aya.getByText(NUMERO_MASQUE)).toBeVisible();

  await verifierAccessibilite(aya, 'pièces retrouvées');
  await aya.getByRole('button', { name: /Oui, payer/ }).click();
  await verifierAccessibilite(aya, 'paiement');
  await aya.getByRole('radio', { name: /^1[\s ]000 F$/ }).click();
  await choisirOperateur(aya, 'Moov Money');
  await aya.locator('#pay-submit').click();
  await expect(aya.getByText('Récompense consignée')).toBeVisible();

  // 6. Amadou annonce son dépôt au 12e arrondissement
  await amadou.goto('/espace');
  const creneaux = amadou.waitForResponse(r => r.url().includes('/api/v1/transaction/transactions/creneaux/') && r.ok());
  await amadou.getByRole('button', { name: 'Quand irez-vous déposer ?' }).click();
  expect((await (await creneaux).json()).jours_feries).toContain(JOUR_FERIE);
  const dialogue = amadou.getByRole('dialog');
  const autres = dialogue.getByRole('button', { name: /Voir les \d+ autres postes/ });
  if (await autres.isVisible()) await autres.click();
  await dialogue.getByRole('button', { name: /12e arrondissement/ }).first().click();
  // Le jour férié (un jour de semaine, avant la date limite) n'est pas proposé
  const jours = dialogue.locator('p:text("Quel jour ?") + div button');
  await expect(jours.first()).toBeVisible();
  const ferieAffiche = new Date(`${JOUR_FERIE}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  await expect.poll(() => jours.locator('span.text-xs').allTextContents()).not.toContain(ferieAffiche);
  await jours.first().click();
  await dialogue.locator('p:text("À quelle heure ?") + div button').first().click();
  await amadou.locator('#plan-confirm-btn').click();
  await expect(dialogue).toBeHidden();
  const codeDepot = (await amadou.locator('p:text("Code à donner à l\'agent") + p').textContent())!.trim();
  expect(codeDepot).toMatch(/^DEP-\d{6}$/);

  // 7. L'agent se connecte avec son matricule et son mot de passe provisoire, le
  //    remplace (première connexion), puis enregistre le dépôt, photo à l'appui.
  //    Les projets dev et build partagent le backend : le mot de passe provisoire est redonné à chaque passage.
  donnees('agent_provisoire', 'E2E-001', 'Provisoire-E2E-01');
  await agent.goto('/commissariat');
  await accepterConditions(agent);
  await agent.locator('#agent-matricule').fill('e2e-001');
  await agent.locator('#agent-password').fill('pas-le-bon');
  await agent.locator('#commissariat-login-btn').click();
  await expect(agent.getByRole('alert').filter({ hasText: 'Matricule ou mot de passe incorrect' })).toBeVisible();
  await agent.locator('#agent-password').fill('Provisoire-E2E-01');
  await agent.locator('#commissariat-login-btn').click();
  await expect(agent.getByRole('heading', { name: 'Choisissez votre mot de passe' })).toBeVisible();
  await agent.locator('#agent-new-password').fill('Garde-Abobo-2026');
  await agent.locator('#agent-new-password-confirm').fill('Garde-Abobo-2026');
  await agent.locator('#commissariat-change-password-btn').click();
  await expect(agent.getByRole('button', { name: /Enregistrer un dépôt/ }).first()).toBeVisible();
  await verifierAccessibilite(agent, 'tableau de bord agent');
  await agent.getByRole('button', { name: /Enregistrer un dépôt/ }).first().click();
  await agent.locator('#depot-code').fill(codeDepot);
  await agent.locator('#depot-search-btn').click();
  await agent.locator('#depot-depositor-id').fill('C00214578991');
  await agent.locator('#depot-photo').setInputFiles(photo('depot.png'));
  await agent.locator('#depot-check-identity').check();
  await agent.locator('#depot-check-document').check();
  await agent.locator('#depot-submit-btn').click();
  await expect(agent.getByText('Dépôt enregistré')).toBeVisible();

  // Inventaire du coffre : la pièce est bien là
  await agent.getByRole('button', { name: /Registre des pièces/ }).first().click();
  await agent.locator('#inventory-start').click();
  await agent.getByRole('dialog').getByRole('checkbox').first().check();
  await agent.getByRole('button', { name: 'Tout est présent, enregistrer' }).click();
  await expect(agent.getByText(/conforme\./)).toBeVisible();

  // Fiche de la pièce dans le registre : ce qu'a déclaré Amadou (nom recopié sans
  // accent, lieu et date de la découverte), pas le nom déclaré par Aya ni la date du dépôt
  await agent.getByRole('row', { name: new RegExp(codeDepot) }).click();
  const fiche = agent.getByRole('dialog', { name: codeDepot });
  const ligne = (libelle: string) =>
    fiche.locator('dl > div').filter({ has: agent.locator('dt', { hasText: new RegExp(`^${libelle}$`) }) }).locator('dd');
  await expect(ligne('Nom inscrit')).toHaveText(nomSurPiece);
  await expect(ligne('Lieu')).toHaveText('Plateau, gare Sotra');
  await expect(ligne('Date')).toHaveText(enFrancais(DATE_DECOUVERTE));
  await expect(ligne('Numéro')).toHaveText(NUMERO);
  await verifierAccessibilite(agent, 'fiche du dépôt');
  await fiche.getByRole('button', { name: 'Fermer' }).click();
  await expect(fiche).toBeHidden();

  // 8. Aya voit son code de retrait
  const apresPaiement = listeDossiers(aya);
  await aya.goto('/espace');
  // Récompense payée : le numéro complet et les photos d'origine
  const { piece: vueApres } = await pieceTrouvee(apresPaiement);
  expect(vueApres.numero_document).toBe(NUMERO);
  // L'adresse d'une photo change avec son expiration : on compare le fichier désigné
  expect(fichierDuLien(vueApres.photo_document)).toBe(fichierDuLien(original.photo_document));
  expect(fichierDuLien(vueApres.photo_document_verso)).toBe(fichierDuLien(original.photo_document_verso));
  const codeRetrait = (await aya.locator('p:text("Allez la chercher avec ce code :") + p').textContent())!.trim();
  expect(codeRetrait).toMatch(/^RET-\d{6}$/);

  // 9. Au guichet : code, identité, QR de décharge scanné par Aya, remise
  await agent.getByRole('button', { name: /Remettre une pièce/ }).first().click();
  await agent.locator('#guichet-code').fill(codeRetrait);
  await agent.getByRole('button', { name: /Vérifier le code/ }).click();
  await agent.locator('#guichet-owner-id').fill('C0092482');
  await agent.getByText('La personne présente correspond aux informations du dossier.').click();
  await agent.getByRole('button', { name: /Afficher le code de décharge/ }).click();
  const lienDecharge = (await agent.locator('#signature-qr p.font-mono').textContent())!.trim();
  expect(lienDecharge).toContain('?decharge=');

  await aya.goto(lienDecharge.replace(/^https?:\/\/[^/]+/, ''));
  await expect(aya.getByText(/Décharge signée/)).toBeVisible();

  await expect(agent.getByText('Décharge signée par le propriétaire')).toBeVisible({ timeout: 20_000 });
  await agent.getByRole('button', { name: 'Confirmer la remise' }).click();
  await expect(agent.getByText('Restitution Clôturée')).toBeVisible();

  // 10. L'équipe KLATA voit l'activité dans la supervision
  const equipe = await (await browser.newContext()).newPage();
  await equipe.goto('/');
  await accepterConditions(equipe);
  await equipe.locator('#nav-auth-menu-btn').click();
  await equipe.locator('#nav-auth-login-btn').click();
  await equipe.locator('#auth-phone').fill('07 00 00 00 98');
  await equipe.locator('#submit-phone-btn').click();
  await saisirCode(equipe);
  await expect(equipe.locator('#otp-auth-modal')).toBeHidden();
  await equipe.goto('/supervision');
  await expect(equipe.getByRole('heading', { name: 'Supervision' })).toBeVisible();
  await expect(equipe.getByText('Restitutions', { exact: true })).toBeVisible();
  await verifierAccessibilite(equipe, 'supervision');

  // 11. Amadou reçoit sa récompense, pourboire compris : 4 000 + 1 000 F (550 F vont à la police)
  await amadou.goto('/espace/argent');
  await expect(amadou.getByText(/5[\s ]000 F/).first()).toBeVisible();
});
