import { BrowserContext, expect, Page, test } from '@playwright/test';
import { accepterConditions, connecter, donnees, telephone, verifierAccessibilite } from './outils';

/**
 * Le site construit, tel qu'il est servi en production (projet « build »
 * seulement, voir playwright.config.ts) : CSP active, écrans chargés à la
 * demande, service worker. Ce qui casse sur un vrai téléphone : un module qui
 * ne se télécharge pas, le réseau qui coupe pendant le renouvellement de la
 * session, l'application ouverte hors ligne.
 */

const jetons = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('klata.jetons') ?? 'null') as { access: string; refresh: string } | null);

/** Noms des requêtes gardées dans les caches de l'application (chemins) */
const contenuDesCaches = (page: Page) =>
  page.evaluate(async () => {
    const chemins: string[] = [];
    for (const nom of await caches.keys()) {
      if (!nom.startsWith('klata-')) continue;
      const cache = await caches.open(nom);
      for (const requete of await cache.keys()) chemins.push(new URL(requete.url).pathname);
    }
    return chemins;
  });

/** Attend que le service worker contrôle la page */
async function serviceWorkerActif(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

test('CSP posée dans la page et aucune violation sur les écrans publics', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { violations: string[] }).violations = [];
    document.addEventListener('securitypolicyviolation', e =>
      (window as unknown as { violations: string[] }).violations.push(`${e.violatedDirective} ${e.blockedURI}`)
    );
  });
  const reponse = await page.goto('/');
  const html = await reponse!.text();
  expect(html).toMatch(/<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self';/);
  await accepterConditions(page);
  for (const chemin of ['/', '/tarifs', '/suivi', '/declarer/perte', '/declarer/trouvaille', '/commissariat', '/a-propos']) {
    await page.goto(chemin);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[aria-label="Chargement"]')).toHaveCount(0);
    const violations = await page.evaluate(() => (window as unknown as { violations: string[] }).violations);
    expect(violations, `CSP sur ${chemin}`).toEqual([]);
  }
});

test.describe('module qui ne se télécharge pas', () => {
  // Sans service worker : le module doit vraiment manquer (pas servi par le cache)
  test.use({ serviceWorkers: 'block' });

  test('pas de page blanche : un seul rechargement automatique, puis un écran d\'erreur qui permet de réessayer', async ({ page }) => {
    await page.goto('/');
    await accepterConditions(page);

    let chargementsDuModule = 0;
    await page.route('**/assets/TrackingView-*.js', route => {
      chargementsDuModule += 1;
      return route.abort('internetdisconnected');
    });
    let documents = 0;
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame()) documents += 1;
    });

    await page.goto('/suivi');
    const erreur = page.locator('#screen-error');
    await expect(erreur).toBeVisible();
    await expect(erreur).toContainText('Cet écran n’a pas pu s’ouvrir');
    // La page n'est pas blanche : la navigation reste là
    await expect(page.locator('#nav-auth-menu-btn')).toBeVisible();
    // Le goto, puis un seul rechargement automatique (garde en sessionStorage)
    await page.waitForTimeout(1_500);
    expect(documents).toBe(2);
    expect(chargementsDuModule).toBe(2);
    await verifierAccessibilite(page, 'écran d\'erreur');

    // Le réseau revient : « Réessayer » recharge et l'écran s'ouvre
    await page.unroute('**/assets/TrackingView-*.js');
    await erreur.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.locator('#track-ref')).toBeVisible();
    await expect(erreur).toHaveCount(0);
  });
});

test.describe('session et réseau', () => {
  test('réseau coupé pendant le renouvellement de la session : la session est gardée, puis reprise', async ({ page }) => {
    const titulaire = telephone(60);
    donnees('compte', titulaire.api);
    await connecter(page, titulaire.saisie);
    await page.goto('/espace');
    await expect(page.locator('#my-space')).toBeVisible();

    // Jeton d'accès expiré (refusé par le serveur), renouvellement impossible : réseau coupé
    const avant = (await jetons(page))!;
    await page.evaluate(j => localStorage.setItem('klata.jetons', JSON.stringify({ ...j, access: 'expire' })), avant);
    let renouvellements = 0;
    await page.route('**/api/v1/compte/token/refresh/', route => {
      renouvellements += 1;
      return route.abort('internetdisconnected');
    });
    await page.reload();

    const horsLigne = page.locator('#space-offline');
    await expect(horsLigne).toBeVisible();
    await expect(horsLigne).toContainText('Vous restez connecté');
    expect(renouvellements).toBeGreaterThan(0);
    // Toujours connecté : le jeton de renouvellement est gardé
    expect((await jetons(page))?.refresh).toBe(avant.refresh);
    await verifierAccessibilite(page, 'espace hors ligne');

    // Le réseau revient : « Réessayer » renouvelle la session et ouvre l'espace
    await page.unroute('**/api/v1/compte/token/refresh/');
    await horsLigne.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.locator('#my-space')).toBeVisible();
    const apres = (await jetons(page))!;
    expect(apres.access).not.toBe('expire');
  });

  test('contre-épreuve : renouvellement refusé par le serveur, la session se termine', async ({ page }) => {
    const titulaire = telephone(61);
    donnees('compte', titulaire.api);
    await connecter(page, titulaire.saisie);
    await page.goto('/espace');
    await expect(page.locator('#my-space')).toBeVisible();

    // Jetons invalides des deux côtés : le serveur refuse vraiment le renouvellement
    await page.evaluate(() => localStorage.setItem('klata.jetons', JSON.stringify({ access: 'expire', refresh: 'invalide' })));
    const refus = page.waitForResponse(r => r.url().endsWith('/api/v1/compte/token/refresh/'));
    await page.reload();
    expect((await refus).status()).toBe(401);
    await expect.poll(() => jetons(page)).toBeNull();
    await expect(page.locator('#my-space')).toHaveCount(0);
    await expect(page.locator('#space-offline')).toHaveCount(0);
  });
});

test.describe('hors ligne (service worker)', () => {
  /** Ouvre des écrans en ligne, attend qu'ils soient gardés, puis coupe le réseau */
  async function visiterPuisCouper(page: Page, context: BrowserContext, chemins: string[]) {
    await page.goto('/');
    await accepterConditions(page);
    await serviceWorkerActif(page);
    for (const chemin of chemins) {
      await page.goto(chemin);
      await page.waitForLoadState('networkidle');
    }
    // Le module de chaque écran visité est dans le cache
    await expect.poll(async () => (await contenuDesCaches(page)).filter(c => c.startsWith('/assets/TrackingView-')).length).toBe(1);
    await context.setOffline(true);
    // Le banc coupe bien aussi le réseau du service worker (sinon le test ne prouverait rien)
    const sonde = await page.evaluate(() =>
      fetch(`/favicon.svg?sonde=${Date.now()}`).then(
        () => 'en ligne',
        () => 'coupé'
      )
    );
    expect(sonde).toBe('coupé');
  }

  test('hors ligne : un écran déjà visité s\'affiche, un écran jamais ouvert dit qu\'on est hors ligne', async ({ page, context }) => {
    await visiterPuisCouper(page, context, ['/tarifs', '/suivi']);

    const suivi = await page.goto('/suivi');
    expect(suivi!.fromServiceWorker()).toBe(true);
    await expect(page.locator('#track-ref')).toBeVisible();

    await page.goto('/tarifs');
    await expect(page.locator('#pricing-cards-container')).toBeVisible();

    // Écran jamais ouvert (son module n'est pas sur l'appareil) : message, pas de page blanche
    const jamais = (await contenuDesCaches(page)).some(c => c.startsWith('/assets/DeclarationForm-'));
    test.skip(jamais, 'Le module du formulaire de déclaration est déjà en cache : cas « jamais ouvert » impossible ici');
    await page.goto('/declarer/perte');
    const erreur = page.locator('#screen-error');
    await expect(erreur).toBeVisible();
    await expect(erreur).toContainText('Vous êtes hors ligne');
    // Page autonome (sans barre de navigation) : un lien de secours ramène à l'accueil, déjà en cache
    await erreur.getByRole('button', { name: 'Revenir à l’accueil' }).click();
    await expect(page.locator('#hero-search-input')).toBeVisible();
  });

  test('l\'administration (/gestion/), l\'API et les fichiers ne sont jamais mis en cache', async ({ page, context }) => {
    // /gestion/ ouverte en ligne (le serveur de test y répond par la page de l'application)
    await page.goto('/');
    await accepterConditions(page);
    await serviceWorkerActif(page);
    const gestion = await page.goto('/gestion/');
    expect(gestion!.fromServiceWorker()).toBe(false);
    await page.goto('/tarifs');
    await page.waitForLoadState('networkidle');

    const chemins = await contenuDesCaches(page);
    expect(chemins.length).toBeGreaterThan(0);
    expect(chemins.filter(c => /^\/(gestion|admin|api|media)(\/|$)/.test(c))).toEqual([]);

    // Hors ligne, /gestion/ n'est pas servie depuis le cache
    await context.setOffline(true);
    await expect(page.goto('/gestion/')).rejects.toThrow(/ERR_INTERNET_DISCONNECTED/);
  });

  test('déconnexion : les caches de l\'application sont vidés sur l\'appareil', async ({ page }) => {
    const titulaire = telephone(62);
    donnees('compte', titulaire.api);
    await connecter(page, titulaire.saisie);
    await serviceWorkerActif(page);
    await page.goto('/espace');
    await expect(page.locator('#my-space')).toBeVisible();
    await expect.poll(async () => (await contenuDesCaches(page)).length).toBeGreaterThan(0);

    await page.goto('/espace/compte');
    await page.locator('#account-logout').click();
    await expect(page.locator('#nav-auth-menu-btn')).toBeVisible();
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter(n => n.startsWith('klata-')))).toEqual([]);
  });
});
