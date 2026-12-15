/**
 * Grille tarifaire affichée sur le site, lue dans l'API : c'est elle que la
 * facturation applique (tarifs modifiables par l'administration, pack réglé par
 * la configuration du serveur). data.ts ne sert que de repli : premier affichage,
 * hors ligne ou erreur.
 *
 * Chargée une seule fois pour toute l'application, gardée en mémoire. Un échec
 * n'est pas mémorisé : le prochain écran qui affiche un prix réessaie.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { documents as apiDocuments, dossiers } from '../api/klata';
import { ApiTarifPack, ApiTypeDocument } from '../api/types';
import { DocumentTypeConfig } from '../types';
import {
  DOCUMENT_CONFIGS,
  MULTI_DOC_PACK,
  PackPricing,
  Pricing,
  PricingTier,
  getDocumentPricing,
  regrouperParTarif,
  resolveDocumentTypeId,
} from '../data';

export interface Tarifs {
  documents: DocumentTypeConfig[];
  paliers: PricingTier[];
  pack: PackPricing;
  /** 'api' quand la grille vient du serveur, 'repli' tant qu'elle n'est pas arrivée */
  source: 'api' | 'repli';
  /** Tarif d'un document seul, d'après son identifiant ou son nom */
  tarifDe: (docId: string) => Pricing;
}

const construire = (documents: DocumentTypeConfig[], pack: PackPricing, source: Tarifs['source']): Tarifs => ({
  documents,
  paliers: regrouperParTarif(documents),
  pack,
  source,
  tarifDe: docId => getDocumentPricing(docId, documents),
});

const REPLI = construire(DOCUMENT_CONFIGS, MULTI_DOC_PACK, 'repli');

let courant: Tarifs = REPLI;
let enCours: Promise<void> | null = null;
const abonnes = new Set<() => void>();

const entier = (valeur: string | number | undefined) => {
  const n = Math.round(Number(valeur));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

/** Type API -> type écran. Les noms et icônes connus restent ceux du site. */
function versConfig(type: ApiTypeDocument): DocumentTypeConfig | null {
  const id = resolveDocumentTypeId(type.slug) ?? resolveDocumentTypeId(type.nom) ?? type.slug;
  const connu = DOCUMENT_CONFIGS.find(c => c.id === id);
  const config = {
    id,
    name: connu?.name ?? type.libelle ?? type.nom,
    icon: connu?.icon ?? 'FileText',
    rewardAmount: entier(type.montant_recompense),
    inventorShare: entier(type.montant_inventeur),
    policeShare: entier(type.part_police),
    klataCommission: entier(type.commission_klata),
    // Prix en pack non réglé (0) ou illisible : la pièce compte à son tarif unitaire
    packPrice: entier(type.prix_pack) > 0 ? entier(type.prix_pack) : undefined,
  };
  const montants = [config.rewardAmount, config.inventorShare, config.policeShare, config.klataCommission];
  return id && montants.every(Number.isFinite) ? config : null;
}

function versPack(tarif: ApiTarifPack): PackPricing | null {
  const pack = {
    minDocs: entier(tarif.nombre_minimum),
    rewardAmount: entier(tarif.montant_recompense),
    inventorShare: entier(tarif.montant_inventeur),
    policeShare: entier(tarif.part_police),
    klataCommission: entier(tarif.commission_klata),
  };
  return Object.values(pack).every(Number.isFinite) && pack.minDocs > 0 ? pack : null;
}

function publier(suivant: Tarifs) {
  courant = suivant;
  abonnes.forEach(prevenir => prevenir());
}

/** Lance le chargement s'il n'a pas encore réussi. Chaque partie garde son repli si elle échoue. */
export function chargerTarifs(): Promise<void> {
  if (courant.source === 'api') return Promise.resolve();
  if (!enCours) {
    enCours = Promise.allSettled([apiDocuments.types(), dossiers.tarifPack()]).then(([types, tarifPack]) => {
      const documents =
        types.status === 'fulfilled' && Array.isArray(types.value)
          ? types.value
              .filter(t => t.active !== false)
              .map(versConfig)
              .filter((c): c is DocumentTypeConfig => c !== null)
          : [];
      const pack = tarifPack.status === 'fulfilled' ? versPack(tarifPack.value) : null;
      const complet = documents.length > 0 && pack !== null;
      if (documents.length > 0 || pack) {
        publier(construire(documents.length > 0 ? documents : courant.documents, pack ?? courant.pack, complet ? 'api' : 'repli'));
      }
      // Grille incomplète : on réessaiera au prochain affichage
      if (!complet) enCours = null;
    });
  }
  return enCours;
}

const sAbonner = (prevenir: () => void) => {
  abonnes.add(prevenir);
  return () => {
    abonnes.delete(prevenir);
  };
};

const lire = () => courant;

/** Grille en vigueur : la valeur de repli s'affiche tout de suite, puis celle de l'API. */
export function useTarifs(): Tarifs {
  const tarifs = useSyncExternalStore(sAbonner, lire, lire);
  useEffect(() => {
    void chargerTarifs();
  }, []);
  return tarifs;
}
