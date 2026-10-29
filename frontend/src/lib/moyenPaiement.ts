/**
 * Moyen de paiement Mobile Money transmis à Jèko. Le dernier choisi est retenu
 * sur l'appareil et resservi là où l'écran ne le demande pas (activation d'une
 * annonce depuis l'espace, pack).
 */
export type MoyenPaiement = 'wave' | 'orange' | 'mtn' | 'moov';

export const MOYENS_PAIEMENT: { id: MoyenPaiement; label: string }[] = [
  { id: 'wave', label: 'Wave' },
  { id: 'orange', label: 'Orange Money' },
  { id: 'mtn', label: 'MTN MoMo' },
  { id: 'moov', label: 'Moov Money' },
];

const CLE = 'klata:moyen-paiement';

export function moyenRetenu(): MoyenPaiement {
  try {
    const valeur = localStorage.getItem(CLE);
    if (MOYENS_PAIEMENT.some(m => m.id === valeur)) return valeur as MoyenPaiement;
  } catch {
    // Stockage indisponible (navigation privée) : moyen par défaut
  }
  return 'wave';
}

export function retenirMoyen(moyen: MoyenPaiement) {
  try {
    localStorage.setItem(CLE, moyen);
  } catch {
    // Sans stockage, le choix vaut pour ce paiement seulement
  }
}
