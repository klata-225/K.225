/**
 * Reçu de dépôt imprimable, remis à la personne qui dépose la pièce.
 * Ouvert dans une nouvelle fenêtre et imprimé (ou enregistré en PDF). Ni style
 * ni script en ligne (CSP) : la mise en forme vient de public/recu.css.
 */
import { ApiDepot } from '../api/types';

const echapper = (texte: string) =>
  texte.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function imprimerRecuDepot(depot: ApiDepot) {
  const date = new Date(depot.date_depot).toLocaleString('fr-FR', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const lignes: [string, string][] = [
    ['Référence', depot.code_depot],
    ['Pièce', depot.type_document],
    ['Au nom de', depot.nom_proprietaire],
    ['État', depot.etat_piece_libelle],
    ['Déposée par', depot.deposant_nom || '—'],
    ['Poste', depot.commissariat],
    ['Agent', depot.agent_depot],
    ['Date', date],
  ];
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Reçu de dépôt ${echapper(depot.code_depot)}</title>
<link rel="stylesheet" href="${window.location.origin}/recu.css"></head>
<body>
  <h1>KLATA — Reçu de dépôt</h1>
  <p>La pièce ci-dessous a été remise au poste. Elle sera rendue à son propriétaire sur présentation de son code de retrait et d'une pièce d'identité.</p>
  <table>${lignes.map(([k, v]) => `<tr><th>${echapper(k)}</th><td>${echapper(v)}</td></tr>`).join('')}</table>
  <div class="signature"><div>Signature de l'agent</div><div>Signature du déposant</div></div>
</body></html>`;
  const fenetre = window.open('', '_blank', 'width=600,height=800');
  if (!fenetre) return false;
  fenetre.document.write(html);
  fenetre.document.close();
  // Impression lancée d'ici : la CSP interdit les scripts en ligne, y compris dans cette fenêtre
  let imprime = false;
  const imprimer = () => {
    if (imprime || fenetre.closed) return;
    imprime = true;
    fenetre.focus();
    fenetre.print();
  };
  if (fenetre.document.readyState === 'complete') setTimeout(imprimer, 300);
  else fenetre.addEventListener('load', imprimer);
  // Feuille de style lente ou indisponible : on imprime quand même
  setTimeout(imprimer, 2500);
  return true;
}
