import { DocumentTypeConfig, DeclarationDecouverte, DeclarationPerte } from './types';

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
  }
];

/** Tarif de repli quand le type de document n'est pas reconnu. */
const FALLBACK_PRICING = { rewardAmount: 7000, inventorShare: 5500, policeShare: 800, klataCommission: 700 };

/**
 * Pack multi-documents : à partir de 3 pièces retrouvées ensemble, le propriétaire
 * paie un forfait unique au lieu de la somme des tarifs unitaires.
 */
export const MULTI_DOC_PACK = {
  minDocs: 3,
  rewardAmount: 15000,
  inventorShare: 12000,
  policeShare: 0, // part police du pack : pas encore fixée
  klataCommission: 3000,
};

export interface Pricing {
  rewardAmount: number;
  klataCommission: number;
  inventorShare: number;
  policeShare: number;
}

/** Tarif d'un document seul, d'après son identifiant ou son nom. */
export function getDocumentPricing(docId: string): Pricing {
  const key = docId.toLowerCase();
  const config = DOCUMENT_CONFIGS.find(c => key.includes(c.id) || c.name.toLowerCase().includes(key));
  if (config) {
    return {
      rewardAmount: config.rewardAmount,
      klataCommission: config.klataCommission,
      inventorShare: config.inventorShare,
      policeShare: config.policeShare,
    };
  }

  if (key.includes('cni') || key.includes('identit')) return getDocumentPricing('cni');
  if (key.includes('passeport') || key.includes('passport')) return getDocumentPricing('passport');
  if (key.includes('bancaire') || key.includes('card')) return getDocumentPricing('bank-card');
  if (key.includes('permis') || key.includes('license')) return getDocumentPricing('license');
  return FALLBACK_PRICING;
}

/**
 * Tarif d'un dossier complet : forfait pack dès 3 pièces, sinon somme des tarifs unitaires.
 */
export function getBundlePricing(docIds: string[]): Pricing & { isPack: boolean; docCount: number } {
  const docCount = docIds.length;

  if (docCount >= MULTI_DOC_PACK.minDocs) {
    return {
      rewardAmount: MULTI_DOC_PACK.rewardAmount,
      klataCommission: MULTI_DOC_PACK.klataCommission,
      inventorShare: MULTI_DOC_PACK.inventorShare,
      policeShare: MULTI_DOC_PACK.policeShare,
      isPack: true,
      docCount,
    };
  }

  // Chaque part s'additionne document par document : les montants sont fixés par type
  const parts = docIds.map(getDocumentPricing);
  const somme = (cle: keyof Pricing) => parts.reduce((total, part) => total + part[cle], 0);

  return {
    rewardAmount: somme('rewardAmount'),
    klataCommission: somme('klataCommission'),
    inventorShare: somme('inventorShare'),
    policeShare: somme('policeShare'),
    isPack: false,
    docCount,
  };
}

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

