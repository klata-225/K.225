import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

/**
 * Outils communs aux tests de bout en bout (parcours, validations).
 */

// Petite image PNG valide (photos de pièce et de pièce d'identité)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
export const photo = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/**
 * Aucune violation d'accessibilité grave ou critique sur l'écran affiché.
 * La mesure est refaite quelques fois : un écran encore en train d'apparaître
 * (fondu) donne un faux défaut de contraste, un vrai défaut échoue à chaque essai.
 */
export async function verifierAccessibilite(page: Page, ecran: string) {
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
export async function accepterConditions(page: Page) {
  const bouton = page.getByRole('button', { name: /Accepter & Continuer/ });
  await bouton.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
  if (await bouton.isVisible()) await bouton.click();
}

/** Lit le code affiché en développement (« votre code est 123456 ») puis le saisit. */
export async function saisirCode(page: Page) {
  const notice = page.getByText(/votre code est \d{6}/);
  await expect(notice).toBeVisible();
  const code = (await notice.textContent())!.match(/(\d{6})/)![1];
  // Comme une personne : laisser passer la mise en place de la fenêtre (elle place
  // le curseur dans la première case 300 ms après l'envoi, pas toujours), cliquer
  // dans la première case puis taper ; chaque chiffre fait passer à la case suivante.
  // (Avant correction, taper avant ces 300 ms faisait perdre un chiffre : le focus
  // retardé de OTPAuthModal ramenait le curseur sur la première case en pleine saisie.)
  await page.waitForTimeout(400);
  await page.locator('#otp-0').click();
  await page.keyboard.type(code);
  for (let i = 0; i < 6; i += 1) await expect(page.locator(`#otp-${i}`)).toHaveValue(code[i]);
  await page.locator('#submit-otp-btn').click();
}

/** Inscription complète dans la fenêtre de connexion (déjà ouverte en mode inscription). */
export async function inscrire(page: Page, prenom: string, nom: string, telephone: string) {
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

// ---------------------------------------------------------------- données du banc

/** Exécute e2e/donnees.py (préparation dans la base du backend de test) ; renvoie son JSON */
export function donnees(...args: string[]) {
  const script = path.join(test.info().project.testDir, 'donnees.py');
  const sortie = execFileSync(process.env.E2E_PYTHON ?? 'python', [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  return JSON.parse(sortie.trim().split('\n').pop()!);
}

/**
 * Numéro unique pour ce passage : 05 kk ppppp 0 (kk : clé choisie par le test,
 * ppppp : passage). Les fichiers de tests existants utilisent 01 et 07.
 */
const PASSAGE = String(Date.now() % 100_000).padStart(5, '0');
export const telephone = (cle: number) => {
  const chiffres = `05${String(cle).padStart(2, '0')}${PASSAGE}0`;
  return { api: `+225${chiffres}`, saisie: chiffres.replace(/(\d\d)(?=\d)/g, '$1 ') };
};
/** Lettres propres au passage, pour les noms (qui n'admettent que des lettres) */
export const marquePassage = PASSAGE.replace(/\d/g, c => 'abcdefghij'[Number(c)]);

/**
 * Poste de police réservé à un test : les deux projets (dev, build) partagent le
 * même backend, chaque projet a donc ses propres postes (registre, inventaire,
 * compteur des codes inconnus). ABJ-12 reste au parcours complet.
 */
export const poste = (n: number) => {
  const numero = (test.info().project.name === 'build' ? 20 : 1) + n;
  return `ABJ-${String(numero).padStart(2, '0')}`;
};

/** Connexion par SMS d'un compte déjà créé (espace citoyen) */
export async function connecter(page: Page, saisie: string) {
  await page.goto('/');
  await accepterConditions(page);
  await page.locator('#nav-auth-menu-btn').click();
  await page.locator('#nav-auth-login-btn').click();
  await page.locator('#auth-phone').fill(saisie);
  await page.locator('#submit-phone-btn').click();
  await saisirCode(page);
  await expect(page.locator('#otp-auth-modal')).toBeHidden();
}

/** Choix de l'opérateur avant de payer (fenêtre de paiement ou page de la récompense) */
export async function choisirOperateur(page: Page, operateur = 'Wave') {
  await page.getByRole('radio', { name: operateur, exact: true }).click();
}

/** Mot de passe des agents créés par donnees.py (« agent »), déjà changé après la première connexion */
export const MOT_DE_PASSE_AGENT = 'E2E-Guichet-2026';

/** Connexion d'un agent au guichet (/commissariat) avec son matricule */
export async function connecterAgent(page: Page, matricule: string, motDePasse = MOT_DE_PASSE_AGENT) {
  await page.goto('/commissariat');
  await accepterConditions(page);
  await page.locator('#agent-matricule').fill(matricule);
  await page.locator('#agent-password').fill(motDePasse);
  await page.locator('#commissariat-login-btn').click();
  await expect(page.getByRole('button', { name: /Enregistrer un dépôt/ }).first()).toBeVisible();
}

/**
 * Boîte SMS de test (e2e/backend.py) : dernier SMS reçu par ce numéro dont le
 * texte correspond au motif, attendu quelques secondes.
 */
export async function dernierSms(telephoneApi: string, motif: RegExp) {
  const fichier = process.env.E2E_SMS!;
  let trouve: string | undefined;
  await expect
    .poll(() => {
      const lignes = fs.existsSync(fichier) ? fs.readFileSync(fichier, 'utf8').trim().split('\n').filter(Boolean) : [];
      trouve = lignes
        .map(l => JSON.parse(l) as { telephone: string; message: string })
        .filter(s => s.telephone === telephoneApi && motif.test(s.message))
        .pop()?.message;
      return trouve;
    }, { message: `SMS ${motif} pour ${telephoneApi}` })
    .toBeTruthy();
  return trouve!;
}

/** Les confirmations natives (window.confirm) reçoivent cette réponse, une fois */
export const repondreConfirmation = (page: Page, accepter: boolean) =>
  page.once('dialog', dialogue => void (accepter ? dialogue.accept() : dialogue.dismiss()));

/**
 * Lit l'API avec la session citoyenne de cette page (état du serveur). Préféré à
 * l'interception d'une réponse de la page quand une navigation suit : le corps
 * d'une réponse est perdu si la page change entre-temps.
 */
export async function lireApi<T = any>(page: Page, chemin: string): Promise<T> {
  const jetons = await page.evaluate(() => JSON.parse(localStorage.getItem('klata.jetons') ?? 'null'));
  expect(jetons, 'session citoyenne dans la page').not.toBeNull();
  const reponse = await page.request.get(chemin, { headers: { Authorization: `Bearer ${jetons.access}` } });
  expect(reponse.ok(), `${chemin} : ${reponse.status()}`).toBe(true);
  return (await reponse.json()) as T;
}
