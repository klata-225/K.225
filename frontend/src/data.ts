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

// Initial preloaded data for interactive demo simulation
export const INITIAL_LOSS_DECLARATIONS: DeclarationPerte[] = [
  {
    id: 'perte-1',
    userId: 'user-perdant-demo',
    ownerPhone: '+225 07 45 21 11 89',
    documentTypeId: 'cni',
    ownerName: 'Yao Kouassi Stéphane',
    ownerBirthDate: '1992-04-14',
    ownerBirthPlace: 'Yamoussoukro',
    documentNumber: 'C001299200424',
    lostDate: '2026-07-01',
    lostPlace: 'Abidjan, Plateau',
    description: 'Perdu près de l\'immeuble Postel 2001, probablement dans un woro-woro (taxi collectif).',
    status: 'En recherche',
    createdAt: '2026-07-02T10:00:00Z'
  },
  {
    id: 'perte-2',
    userId: 'user-perdant-2',
    documentTypeId: 'passport',
    ownerName: 'Aicha Kone',
    ownerBirthDate: '1995-11-23',
    ownerBirthPlace: 'Abidjan',
    documentNumber: 'AA0095842',
    lostDate: '2026-07-05',
    lostPlace: 'Abidjan, Cocody',
    description: 'Passeport biométrique ivoirien tombé d\'un sac à dos près du centre commercial de la Riviera 3.',
    status: 'En recherche',
    createdAt: '2026-07-05T14:30:00Z'
  }
];

export const INITIAL_FOUND_DECLARATIONS: DeclarationDecouverte[] = [
  {
    id: 'decouverte-1',
    userId: 'user-inventeur-demo',
    finderPhone: '+225 01 02 03 04 05',
    documentTypeId: 'license',
    ownerName: 'Koffi Konan Jean-Pierre',
    documentNumber: 'CI-07-98442',
    foundDate: '2026-07-08',
    foundPlace: 'Bouaké, Grand Marché',
    description: "Ramassé devant le Grand Marché de Bouaké, coincé sous un étal. Le permis est en bon état, juste un coin plié.",
    photoUrl: 'https://images.unsplash.com/photo-1554774853-aae0a22c8aa4?w=600&auto=format&fit=crop&q=60',
    photoVersoUrl: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=600&auto=format&fit=crop&q=60',
    isFeePaid: true,
    status: 'En attente',
    createdAt: '2026-07-08T09:15:00Z'
  },
  {
    id: 'decouverte-awa',
    userId: 'user-inventeur-demo',
    finderPhone: '+225 01 02 03 04 05',
    documentTypeId: 'cni',
    ownerName: 'Awa Coulibaly',
    documentNumber: 'C00458812003',
    foundDate: '2026-07-09',
    foundPlace: "Marché d'Adjamé, Abidjan",
    description: "Trouvée par terre à côté des étals de tissus, vers 11 h. La carte était seule, sans portefeuille.",
    photoUrl: 'https://images.unsplash.com/photo-1554774853-aae0a22c8aa4?w=600&auto=format&fit=crop&q=60',
    photoVersoUrl: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=600&auto=format&fit=crop&q=60',
    isFeePaid: true,
    status: 'En attente',
    createdAt: '2026-07-09T11:20:00Z'
  },
  {
    id: 'decouverte-yao',
    userId: 'user-inventeur-demo',
    finderPhone: '+225 01 02 03 04 05',
    documentTypeId: 'cni',
    ownerName: 'Yao Kouassi Stéphane',
    documentNumber: 'C001299200424',
    foundDate: '2026-07-10',
    foundPlace: 'Marché d\'Adjamé, Abidjan',
    isFeePaid: true,
    status: 'En attente',
    createdAt: '2026-07-10T11:00:00Z'
  }
];

export const INITIAL_TESTIMONIALS = [
  {
    id: 'testi-1',
    name: 'Koffi Konan Jean-Pierre',
    role: 'PROPRIÉTAIRE' as const,
    documentName: 'Permis de Conduire',
    content: "J'avais perdu mon permis de conduire à Bouaké. Grâce à Klata, l'inventeur l'a déposé au commissariat. J'ai récupéré ma pièce en 10 minutes avec mon code sécurisé. Service incroyable !",
    rating: 5,
    date: '14/07/2026',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Koffi'
  },
  {
    id: 'testi-2',
    name: 'Awa Coulibaly',
    role: 'INVENTEUR' as const,
    documentName: "Carte Nationale d'Identité (CNI)",
    content: "J'ai trouvé une CNI par terre au marché d'Adjamé. En la déclarant sur Klata, le propriétaire m'a récompensé de 4 500 FCFA. J'ai déposé le document au commissariat et j'ai reçu mes fonds instantanément sur Wave.",
    rating: 5,
    date: '15/07/2026',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Awa'
  }
];
