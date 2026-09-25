/**
 * Reçu de dépôt imprimable, remis à la personne qui dépose la pièce.
 * Ouvert dans une nouvelle fenêtre et imprimé (ou enregistré en PDF).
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
<style>
  body { font-family: system-ui, sans-serif; color: #0f172a; margin: 24px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p { margin: 0 0 16px; color: #475569; font-size: 13px; }
  table { border-collapse: collapse; width: 100%; max-width: 480px; }
  th, td { text-align: left; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
  th { color: #64748b; font-weight: 500; width: 40%; }
  .signature { margin-top: 48px; display: flex; gap: 48px; font-size: 13px; color: #475569; }
  .signature div { border-top: 1px solid #94a3b8; padding-top: 6px; width: 200px; }
</style></head>
<body>
  <h1>KLATA — Reçu de dépôt</h1>
  <p>La pièce ci-dessous a été remise au poste. Elle sera rendue à son propriétaire sur présentation de son code de retrait et d'une pièce d'identité.</p>
  <table>${lignes.map(([k, v]) => `<tr><th>${echapper(k)}</th><td>${echapper(v)}</td></tr>`).join('')}</table>
  <div class="signature"><div>Signature de l'agent</div><div>Signature du déposant</div></div>
  <script>window.onload = () => window.print();</script>
</body></html>`;
  const fenetre = window.open('', '_blank', 'width=600,height=800');
  if (!fenetre) return false;
  fenetre.document.write(html);
  fenetre.document.close();
  return true;
}
