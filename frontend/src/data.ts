import { DocumentTypeConfig, DeclarationDecouverte, DeclarationPerte } from './types';

/**
 * Grille validée par les associés, utilisée seulement en repli : les montants
 * affichés viennent de l'API (lib/tarifs.ts). La « part brute KLATA » d'un type est
 * policeShare + klataCommission ; inventorShare + policeShare + klataCommission
 * vaut toujours rewardAmount.
 */
export const DOCUMENT_CONFIGS: DocumentTypeConfig[] = [
  {
    id: 'cni',
    name: "Carte Nationale d'Identité (CNI)",
    icon: 'IdCard',
    rewardAmount: 3000,
    inventorShare: 2500,
    policeShare: 300,
    klataCommission: 200,
    packPrice: 2500
  },
  {
    id: 'passport',
    name: "Passeport",
    icon: 'FileText',
    rewardAmount: 10000,
    inventorShare: 8000,
    policeShare: 1000,
    klataCommission: 1000,
    packPrice: 8000
  },
  {
    id: 'license',
    name: "Permis de Conduire",
    icon: 'Award',
    rewardAmount: 7000,
    inventorShare: 5500,
    policeShare: 800,
    klataCommission: 700,
    packPrice: 5500
  },
  {
    id: 'bank-card',
    name: "Carte Bancaire",
    icon: 'CreditCard',
    rewardAmount: 10000,
    inventorShare: 8000,
    policeShare: 1000,
    klataCommission: 1000,
    packPrice: 8000
  },
  {
    id: 'attestation',
    name: "Attestation d'identité",
    icon: 'FileUser',
    rewardAmount: 3000,
    inventorShare: 2500,
    policeShare: 300,
    klataCommission: 200,
    packPrice: 2500
  },
  {
    id: 'carte-grise',
    name: "Carte grise",
    icon: 'CarFront',
    rewardAmount: 7000,
    inventorShare: 5500,
    policeShare: 800,
    klataCommission: 700,
    packPrice: 5500
  }
];

/** Tarif de repli quand le type de document n'est pas reconnu. */
const FALLBACK_PRICING = { rewardAmount: 7000, inventorShare: 5500, policeShare: 800, klataCommission: 700 };

/** Prix du pack et nombre minimum de pièces. */
export interface PackPricing extends Pricing {
  minDocs: number;
}

/**
 * Pack multi-documents : proposé au propriétaire, qui le choisit ou non, dès 2
 * pièces trouvées par la même personne. Il coûte la somme de leurs prix en pack
 * (packPrice), jamais plus que rewardAmount (le plafond) ; 80 % à l'inventeur,
 * 10 % à la police, 10 % à KLATA. Jamais appliqué d'office. Valeurs de repli :
 * la grille affichée vient de l'API (voir lib/tarifs.ts).
 */
export const MULTI_DOC_PACK: PackPricing = {
  minDocs: 2,
  rewardAmount: 15000,
  inventorShare: 12000,
  policeShare: 1500,
  klataCommission: 1500,
};

export interface Pricing {
  rewardAmount: number;
  klataCommission: number;
  inventorShare: number;
  policeShare: number;
}

/** Minuscules, sans accents ni ponctuation : « Carte_Grise » -> « carte grise ». */
const normaliser = (valeur: string) =>
  valeur
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Mots-clés reconnus, du plus précis au plus général : la carte grise passe avant
 * la carte bancaire, l'attestation d'identité avant la CNI (« identité »).
 * Chaque mot-clé doit apparaître comme mot entier (ou suite de mots entiers).
 */
const MOTS_CLES: [string, string[]][] = [
  ['carte-grise', ['carte grise', 'grise', 'immatriculation']],
  ['attestation', ['attestation']],
  ['bank-card', ['bank card', 'carte bancaire', 'bancaire', 'bank']],
  ['passport', ['passeport', 'passport']],
  ['license', ['permis', 'license', 'licence']],
  ['cni', ['cni', 'carte nationale', 'identite']],
];

/**
 * Identifiant écran d'un type de document à partir de son identifiant, de son nom
 * affiché, de son libellé API (« Carte grise ») ou de son code (« CARTE_GRISE »).
 * Renvoie null si rien ne correspond, plutôt que de deviner.
 */
export function resolveDocumentTypeId(valeur: string): string | null {
  const cle = normaliser(valeur);
  if (!cle) return null;
  const exact = DOCUMENT_CONFIGS.find(c => normaliser(c.id) === cle || normaliser(c.name) === cle);
  if (exact) return exact.id;
  const mots = ` ${cle} `;
  const trouve = MOTS_CLES.find(([, cles]) => cles.some(m => mots.includes(` ${m} `)));
  return trouve ? trouve[0] : null;
}

/** Tarif d'un document seul, d'après son identifiant ou son nom. */
export function getDocumentPricing(docId: string, documents: DocumentTypeConfig[] = DOCUMENT_CONFIGS): Pricing {
  const id = resolveDocumentTypeId(docId);
  const config = id ? documents.find(c => c.id === id) : undefined;
  if (!config) return FALLBACK_PRICING;
  return {
    rewardAmount: config.rewardAmount,
    klataCommission: config.klataCommission,
    inventorShare: config.inventorShare,
    policeShare: config.policeShare,
  };
}

/**
 * Parts d'un tarif en pourcentages entiers (inventeur, commissariat, KLATA) dont
 * la somme fait toujours 100 : arrondis au plus fort reste (CNI 2 500 / 300 / 200
 * sur 3 000 -> 83 / 10 / 7).
 */
export function pourcentages(pricing: Pricing): { inventeur: number; police: number; klata: number } {
  const parts = [pricing.inventorShare, pricing.policeShare, pricing.klataCommission];
  const total = pricing.rewardAmount > 0 ? pricing.rewardAmount : parts.reduce((s, p) => s + p, 0);
  if (total <= 0) return { inventeur: 0, police: 0, klata: 0 };
  const exacts = parts.map(p => (p * 100) / total);
  const arrondis = exacts.map(Math.floor);
  let reste = 100 - arrondis.reduce((s, p) => s + p, 0);
  [0, 1, 2]
    .sort((a, b) => exacts[b] - arrondis[b] - (exacts[a] - arrondis[a]))
    .forEach(i => {
      if (reste > 0) {
        arrondis[i] += 1;
        reste -= 1;
      }
    });
  return { inventeur: arrondis[0], police: arrondis[1], klata: arrondis[2] };
}

/** Un palier de prix et les types de document qui le partagent. */
export interface PricingTier extends Pricing {
  docs: DocumentTypeConfig[];
  /** Prix de chacune de ces pièces dans un pack (absent : tarif unitaire) */
  packPrice?: number;
}

/** Types regroupés par tarif identique, du moins cher au plus cher. */
export function regrouperParTarif(documents: DocumentTypeConfig[]): PricingTier[] {
  return documents
    .reduce<PricingTier[]>((paliers, doc) => {
      const palier = paliers.find(
        p =>
          p.rewardAmount === doc.rewardAmount &&
          p.inventorShare === doc.inventorShare &&
          p.policeShare === doc.policeShare &&
          p.klataCommission === doc.klataCommission &&
          p.packPrice === doc.packPrice
      );
      if (palier) palier.docs.push(doc);
      else
        paliers.push({
          rewardAmount: doc.rewardAmount,
          inventorShare: doc.inventorShare,
          policeShare: doc.policeShare,
          klataCommission: doc.klataCommission,
          packPrice: doc.packPrice,
          docs: [doc],
        });
      return paliers;
    }, [])
    .sort((a, b) => a.rewardAmount - b.rewardAmount);
}

/** Clé React stable d'un palier : deux paliers peuvent avoir le même prix mais des parts différentes. */
export const cleDePalier = (palier: PricingTier) => palier.docs.map(d => d.id).join('+');

