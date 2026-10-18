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
    rewardAmount: 5000,
    inventorShare: 4000,
    policeShare: 550,
    klataCommission: 450
  },
  {
    id: 'passport',
    name: "Passeport",
    icon: 'FileText',
    rewardAmount: 10000,
    inventorShare: 8000,
    policeShare: 1000,
    klataCommission: 1000
  },
  {
    id: 'license',
    name: "Permis de Conduire",
    icon: 'Award',
    rewardAmount: 7000,
    inventorShare: 5500,
    policeShare: 800,
    klataCommission: 700
  },
  {
    id: 'bank-card',
    name: "Carte Bancaire",
    icon: 'CreditCard',
    rewardAmount: 10000,
    inventorShare: 8000,
    policeShare: 1000,
    klataCommission: 1000
  },
  {
    id: 'attestation',
    name: "Attestation d'identité",
    icon: 'FileUser',
    rewardAmount: 5000,
    inventorShare: 4000,
    policeShare: 550,
    klataCommission: 450
  },
  {
    id: 'carte-grise',
    name: "Carte grise",
    icon: 'CarFront',
    rewardAmount: 7000,
    inventorShare: 5500,
    policeShare: 800,
    klataCommission: 700
  }
];

/** Tarif de repli quand le type de document n'est pas reconnu. */
const FALLBACK_PRICING = { rewardAmount: 7000, inventorShare: 5500, policeShare: 800, klataCommission: 700 };

/** Prix du pack et nombre minimum de pièces. */
export interface PackPricing extends Pricing {
  minDocs: number;
}

/**
 * Pack multi-documents : proposé au propriétaire, qui le choisit ou non, quand au
 * moins 3 pièces trouvées par la même personne coûtent plus cher une à une que le
 * pack. Jamais appliqué d'office. Valeurs de repli : la grille affichée vient de
 * l'API (voir lib/tarifs.ts).
 */
export const MULTI_DOC_PACK: PackPricing = {
  minDocs: 3,
  rewardAmount: 15000,
  inventorShare: 10000,
  policeShare: 1500,
  klataCommission: 3500,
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

/** Un palier de prix et les types de document qui le partagent. */
export interface PricingTier extends Pricing {
  docs: DocumentTypeConfig[];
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
          p.klataCommission === doc.klataCommission
      );
      if (palier) palier.docs.push(doc);
      else
        paliers.push({
          rewardAmount: doc.rewardAmount,
          inventorShare: doc.inventorShare,
          policeShare: doc.policeShare,
          klataCommission: doc.klataCommission,
          docs: [doc],
        });
      return paliers;
    }, [])
    .sort((a, b) => a.rewardAmount - b.rewardAmount);
}

/** Clé React stable d'un palier : deux paliers peuvent avoir le même prix mais des parts différentes. */
export const cleDePalier = (palier: PricingTier) => palier.docs.map(d => d.id).join('+');

export const POPULAR_CITIES = [
  'Abidjan',
  'Yamoussoukro',
  'Bouaké',
  'San-Pédro',
  'Korhogo',
  'Daloa',
  'Man',
  'Gagnoa',
  'Grand-Bassam',
  'Abengourou',
  'Korhogo',
  'Sinfra'
];

