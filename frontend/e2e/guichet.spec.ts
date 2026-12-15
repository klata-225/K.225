import { expect, Page, test } from '@playwright/test';
import { connecterAgent, donnees, poste, telephone, verifierAccessibilite } from './outils';

/**
 * Guichet du commissariat, ce qui casse en vrai : codes inconnus (DEP, RET),
 * agent bloqué après trop d'essais au hasard, inventaire du coffre avec une
 * pièce manquante. Chaque test a son agent et son poste (e2e/donnees.py).
 */

/** GUICHET_ECHECS_MAX_HEURE (backend/klata/settings.py, 20 par défaut) */
const ECHECS_MAX = 20;
const MESSAGE_RET_INCONNU = 'Aucune pièce en garde ne correspond à ce code.';
const MESSAGE_BLOQUE = 'Trop de codes inconnus saisis. Réessayez dans une heure ou contactez KLATA.';

/** Saisit un code de retrait au guichet ; renvoie la réponse du serveur */
async function verifierRetrait(agent: Page, code: string) {
  await agent.locator('#guichet-code').fill(code);
  const reponse = agent.waitForResponse(
    r => r.url().endsWith('/api/v1/commissariat/reclamations/') && r.request().method() === 'POST'
  );
  await agent.getByRole('button', { name: /Vérifier le code/ }).click();
  return reponse;
}

test('guichet : codes DEP et RET inconnus refusés, agent bloqué après 20 essais, même avec un bon code', async ({ page: agent }) => {
  test.setTimeout(240_000);
  const agentTel = telephone(30);
  const { matricule } = donnees('agent', agentTel.api, poste(2)) as { matricule: string };
  const [piece] = donnees('garde', agentTel.api, telephone(31).api, telephone(32).api, 'CNI').pieces as Array<{ retrait: string }>;
  await connecterAgent(agent, matricule);

  // Dépôt : code inconnu, message sous le champ, le formulaire de dépôt ne s'ouvre pas
  await agent.getByRole('button', { name: /Enregistrer un dépôt/ }).first().click();
  await agent.locator('#depot-code').fill('DEP-000000');
  const recherche = agent.waitForResponse(r => r.url().includes('/api/v1/commissariat/') && r.status() === 404);
  await agent.locator('#depot-search-btn').click();
  await recherche;
  await expect(agent.locator('#depot-code-error')).toHaveText('Aucun dossier ne correspond à ce code.');
  await expect(agent.locator('#depot-depositor-id')).toHaveCount(0);
  await verifierAccessibilite(agent, 'code de dépôt inconnu');

  // Restitution : le vrai code ouvre la fiche (avant tout blocage)…
  await agent.goto('/commissariat');
  await agent.getByRole('button', { name: /Remettre une pièce/ }).first().click();
  expect((await verifierRetrait(agent, piece.retrait)).ok()).toBe(true);
  await expect(agent.locator('#guichet-owner-id')).toBeVisible();

  // …un code inconnu est refusé avec un message, sans rien ouvrir
  await agent.goto('/commissariat');
  await agent.getByRole('button', { name: /Remettre une pièce/ }).first().click();
  expect((await verifierRetrait(agent, 'RET-000000')).status()).toBe(400);
  const alerte = agent.getByRole('alert').filter({ hasText: /code/ });
  await expect(alerte).toHaveText(MESSAGE_RET_INCONNU);
  await expect(agent.locator('#guichet-owner-id')).toHaveCount(0);
  await verifierAccessibilite(agent, 'code de retrait inconnu');

  // Essais au hasard jusqu'au plafond (le code DEP inconnu compte aussi)
  for (let essai = 3; essai <= ECHECS_MAX; essai += 1) {
    const code = `RET-${String(100000 + essai).slice(-6)}`;
    expect((await verifierRetrait(agent, code)).status(), `essai ${essai}`).toBe(400);
  }

  // Bloqué : même le bon code est refusé, avec un message clair
  const bloque = await verifierRetrait(agent, piece.retrait);
  expect(bloque.status()).toBe(429);
  await expect(alerte).toHaveText(MESSAGE_BLOQUE);
  await expect(agent.locator('#guichet-owner-id')).toHaveCount(0);

  // Le dépôt aussi est fermé
  await agent.goto('/commissariat');
  await agent.getByRole('button', { name: /Enregistrer un dépôt/ }).first().click();
  await agent.locator('#depot-code').fill('DEP-123456');
  await agent.locator('#depot-search-btn').click();
  await expect(agent.locator('#depot-code-error')).toHaveText(MESSAGE_BLOQUE);
});

test('inventaire du coffre : une pièce manquante est signalée, avec la bonne pièce', async ({ page: agent }) => {
  const agentTel = telephone(33);
  const { matricule } = donnees('agent', agentTel.api, poste(3)) as { matricule: string };
  const pieces = donnees('garde', agentTel.api, telephone(34).api, telephone(35).api, 'CNI,PERMIS').pieces as Array<{ depot: number }>;
  await connecterAgent(agent, matricule);

  await agent.getByRole('button', { name: /Registre des pièces/ }).first().click();
  await agent.locator('#inventory-start').click();
  const dialogue = agent.getByRole('dialog');
  const cases = dialogue.getByRole('checkbox');
  await expect(cases).toHaveCount(2);
  await verifierAccessibilite(agent, 'inventaire du coffre');

  // Une seule pièce cochée présente : l'autre est déclarée manquante
  await cases.first().check();
  const enregistrer = dialogue.getByRole('button', { name: 'Enregistrer (1 manquante(s))' });
  await expect(enregistrer).toBeVisible();
  const envoi = agent.waitForRequest(r => r.url().includes('/inventaire') && r.method() === 'POST');
  const reponse = agent.waitForResponse(r => r.url().includes('/inventaire') && r.request().method() === 'POST');
  await enregistrer.click();
  const presents = (await envoi).postDataJSON().presents as number[];
  const resultat = await (await reponse).json();
  expect((await reponse).ok()).toBe(true);
  expect(presents).toHaveLength(1);
  expect(resultat.conforme).toBe(false);
  // La pièce manquante est exactement celle qui n'a pas été cochée
  const manquants = (resultat.manquants as Array<number | { id: number }>).map(m => (typeof m === 'number' ? m : m.id));
  expect(manquants).toHaveLength(1);
  expect([...presents, ...manquants].sort()).toEqual(pieces.map(p => p.depot).sort());

  await expect(dialogue).toBeHidden();
  await expect(agent.getByText(/1 pièce\(s\) manquante\(s\), KLATA est prévenu\./)).toBeVisible();
});
