import { DocumentTypeConfig, DeclarationDecouverte, DeclarationPerte } from './types';

export const DOCUMENT_CONFIGS: DocumentTypeConfig[] = [
  {
    id: 'cni',
    name: "Carte Nationale d'Identité (CNI)",
    icon: 'IdCard',
    rewardAmount: 5000,
    klataCommission: 500,
    inventorShare: 4500
  },
  {
    id: 'passport',
    name: "Passeport",
    icon: 'FileText',
    rewardAmount: 10000,
    klataCommission: 1000,
    inventorShare: 9000
  },
  {
    id: 'license',
    name: "Permis de Conduire",
    icon: 'Award',
    rewardAmount: 7000,
    klataCommission: 700,
    inventorShare: 6300
  },
  {
    id: 'bank-card',
    name: "Carte Bancaire",
    icon: 'CreditCard',
    rewardAmount: 10000,
    klataCommission: 1000,
    inventorShare: 9000
  }
];

/** Part reversée à l'inventeur sur un document seul : 90 %. */
export const UNIT_INVENTOR_RATE = 0.9;

/** Tarif de repli quand le type de document n'est pas reconnu. */
const FALLBACK_PRICING = { rewardAmount: 7000, klataCommission: 700, inventorShare: 6300 };

/**
 * Pack multi-documents : à partir de 3 pièces retrouvées ensemble, le propriétaire
 * paie un forfait unique au lieu de la somme des tarifs unitaires.
 */
export const MULTI_DOC_PACK = {
  minDocs: 3,
  rewardAmount: 15000,
  inventorShare: 12000, // 80 %
  klataCommission: 3000, // 20 %
};

export interface Pricing {
  rewardAmount: number;
  klataCommission: number;
  inventorShare: number;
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
    };
  }

  if (key.includes('cni') || key.includes('identit')) return { rewardAmount: 5000, klataCommission: 500, inventorShare: 4500 };
  if (key.includes('passeport') || key.includes('passport')) return { rewardAmount: 10000, klataCommission: 1000, inventorShare: 9000 };
  if (key.includes('bancaire') || key.includes('card')) return { rewardAmount: 10000, klataCommission: 1000, inventorShare: 9000 };
  if (key.includes('permis') || key.includes('license')) return { rewardAmount: 7000, klataCommission: 700, inventorShare: 6300 };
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
      isPack: true,
      docCount,
    };
  }

  const total = docIds.reduce((sum, id) => sum + getDocumentPricing(id).rewardAmount, 0);
  const inventorShare = Math.round(total * UNIT_INVENTOR_RATE);

  return {
    rewardAmount: total,
    klataCommission: total - inventorShare,
    inventorShare,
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

