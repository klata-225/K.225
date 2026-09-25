import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

/**
 * Parcours complet d'une pièce, à l'écran, avec trois personnes dans trois
 * navigateurs : Amadou trouve la carte, Aya l'a perdue, l'agent du 12e
 * arrondissement la reçoit puis la rend.
 */

// Petite image PNG valide (photos de pièce et de pièce d'identité)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const photo = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/**
 * Aucune violation d'accessibilité grave ou critique sur l'écran affiché.
 * La mesure est refaite quelques fois : un écran encore en train d'apparaître
 * (fondu) donne un faux défaut de contraste, un vrai défaut échoue à chaque essai.
 */
async function verifierAccessibilite(page: Page, ecran: string) {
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
async function accepterConditions(page: Page) {
  const bouton = page.getByRole('button', { name: /Accepter & Continuer/ });
  await bouton.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
  if (await bouton.isVisible()) await bouton.click();
}

/** Lit le code affiché en développement (« votre code est 123456 ») puis le saisit. */
async function saisirCode(page: Page) {
  const notice = page.getByText(/votre code est \d{6}/);
  await expect(notice).toBeVisible();
  const code = (await notice.textContent())!.match(/(\d{6})/)![1];
  for (let i = 0; i < 6; i += 1) await page.locator(`#otp-${i}`).fill(code[i]);
  await page.locator('#submit-otp-btn').click();
}

/** Inscription complète dans la fenêtre de connexion (déjà ouverte en mode inscription). */
async function inscrire(page: Page, prenom: string, nom: string, telephone: string) {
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

test('une pièce trouvée, réclamée, payée, déposée puis rendue', async ({ browser }) => {
  const amadou = await (await browser.newContext()).newPage();
  const aya = await (await browser.newContext()).newPage();
  const agent = await (await browser.newContext()).newPage();

  // 1. Amadou s'inscrit puis déclare la carte trouvée et paie les frais d'annonce
  await amadou.goto('/');
  await accepterConditions(amadou);
  await amadou.locator('#nav-auth-menu-btn').click();
  await amadou.locator('#nav-auth-register-btn').click();
  await inscrire(amadou, 'Amadou', 'Diallo', '01 01 01 01 21');
  await expect(amadou).toHaveURL(/\/espace$/);
  await verifierAccessibilite(amadou, 'espace personnel');

  await amadou.goto('/declarer/trouvaille');
  await amadou.locator('#submit-declaration-btn').click();
  await amadou.locator('#document-recto-uploader').setInputFiles(photo('carte-recto.png'));
  await amadou.locator('#document-verso-uploader').setInputFiles(photo('carte-verso.png'));
  await amadou.locator('#found-owner-name').fill('Kouame Konan Yao');
  await amadou.locator('#submit-declaration-btn').click();
  await amadou.locator('#decl-place').fill('Plateau, gare Sotra');
  await amadou.locator('#decl-description').fill("Trouvée devant l'arrêt de bus.");
  await amadou.locator('#submit-declaration-btn').click();
  await amadou.locator('#confirm-fee-payment-btn').click();
  await expect(amadou.getByText('Annonce activée')).toBeVisible();

  // 2. Aya, sans compte, déclare sa perte : la carte est retrouvée aussitôt
  await aya.goto('/declarer/perte');
  await accepterConditions(aya);
  await aya.locator('#submit-declaration-btn').click();
  await aya.locator('#cni-ownerName').fill('Kouamé Konan Yao');
  await aya.locator('#cni-birthDate').fill('1994-03-02');
  await aya.locator('#cni-birthPlace').fill('Bouaké');
  await aya.locator('#submit-declaration-btn').click();
  await aya.locator('#decl-place').fill('Plateau');
  await aya.locator('#decl-phone').fill('07 07 07 07 21');
  await aya.locator('#submit-declaration-btn').click();
  await expect(aya.getByText('Votre pièce a été déclarée trouvée')).toBeVisible();
  const numeroSuivi = (await aya.locator('#tracking-refs strong').textContent())!.trim();
  expect(numeroSuivi).toMatch(/^PER-[A-Z2-9]{6}$/);

  // Suivi sans compte, depuis un autre navigateur
  const visiteur = await (await browser.newContext()).newPage();
  await visiteur.goto('/suivi');
  await accepterConditions(visiteur);
  await visiteur.locator('#track-ref').fill(numeroSuivi);
  await visiteur.locator('#track-phone').fill('07 07 07 07 21');
  await visiteur.getByRole('button', { name: 'Suivre ma déclaration' }).click();
  await expect(visiteur.getByText('Une pièce trouvée correspond à votre déclaration.')).toBeVisible();

  // 3. Elle la réclame : inscription avec le même numéro, puis demande envoyée
  await aya.getByRole('button', { name: /m'inscrire pour la récupérer/ }).click();
  await inscrire(aya, 'Aya', 'Kouamé', '07 07 07 07 21');
  await expect(aya.getByText(/Demande envoyée/)).toBeVisible();
  await expect(aya).toHaveURL(/\/espace\/pieces-retrouvees$/);

  // 4. Amadou reçoit la demande (notification) et accorde l'accès
  await amadou.goto('/espace/demandes');
  await amadou.getByRole('button', { name: 'Accorder' }).click();
  await expect(amadou.getByText('Personne ne réclame vos pièces pour le moment.')).toBeVisible();

  // 5. Aya voit la pièce et paie la récompense, avec un pourboire
  await aya.goto('/espace/pieces-retrouvees');
  await verifierAccessibilite(aya, 'pièces retrouvées');
  await aya.getByRole('button', { name: /Oui, payer/ }).click();
  await verifierAccessibilite(aya, 'paiement');
  await aya.getByRole('radio', { name: /^1[\s ]000 F$/ }).click();
  await aya.locator('#pay-submit').click();
  await expect(aya.getByText('Récompense consignée')).toBeVisible();

  // 6. Amadou annonce son dépôt au 12e arrondissement
  await amadou.goto('/espace');
  await amadou.getByRole('button', { name: 'Quand irez-vous déposer ?' }).click();
  const dialogue = amadou.getByRole('dialog');
  const autres = dialogue.getByRole('button', { name: /Voir les \d+ autres postes/ });
  if (await autres.isVisible()) await autres.click();
  await dialogue.getByRole('button', { name: /12e arrondissement/ }).first().click();
  await dialogue.locator('p:text("Quel jour ?") + div button').first().click();
  await dialogue.locator('p:text("À quelle heure ?") + div button').first().click();
  await amadou.locator('#plan-confirm-btn').click();
  await expect(dialogue).toBeHidden();
  const codeDepot = (await amadou.locator('p:text("Code à donner à l\'agent") + p').textContent())!.trim();
  expect(codeDepot).toMatch(/^DEP-\d{6}$/);

  // 7. L'agent se connecte par SMS et enregistre le dépôt, photo à l'appui
  await agent.goto('/commissariat');
  await accepterConditions(agent);
  await agent.locator('#agent-phone').fill('07 00 00 00 99');
  await agent.locator('#commissariat-send-code-btn').click();
  const notice = agent.getByText(/votre code est \d{6}/);
  await expect(notice).toBeVisible();
  await agent.locator('#agent-code').fill((await notice.textContent())!.match(/(\d{6})/)![1]);
  await agent.locator('#commissariat-login-btn').click();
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

  // 8. Aya voit son code de retrait
  await aya.goto('/espace');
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

  // 11. Amadou reçoit sa récompense, pourboire compris : 4 500 + 1 000 F
  await amadou.goto('/espace/argent');
  await expect(amadou.getByText(/5[\s ]500 F/).first()).toBeVisible();
});
