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

/**
 * Calcule la tarification exacte d'un document selon que l'utilisateur ait perdu un document unique ou plusieurs
 */
export function getDocumentPricing(docId: string, hasMultipleDocs: boolean) {
  const id = docId.toLowerCase();
  
  if (hasMultipleDocs) {
    // Tarifs réduits dégressifs "Prix abordable" si plusieurs documents perdus
    if (id.includes('cni')) {
      return { rewardAmount: 3000, klataCommission: 300, inventorShare: 2700 };
    } else if (id.includes('card') || id.includes('bancaire')) {
      return { rewardAmount: 8000, klataCommission: 800, inventorShare: 7200 };
    } else if (id.includes('license') || id.includes('permis')) {
      return { rewardAmount: 5500, klataCommission: 550, inventorShare: 4950 };
    } else if (id.includes('passport') || id.includes('passeport')) {
      return { rewardAmount: 8000, klataCommission: 800, inventorShare: 7200 };
    }
    return { rewardAmount: 5000, klataCommission: 500, inventorShare: 4500 };
  } else {
    // Tarifs standards de base pour document unique
    if (id.includes('cni')) {
      return { rewardAmount: 5000, klataCommission: 500, inventorShare: 4500 };
    } else if (id.includes('passport') || id.includes('passeport')) {
      return { rewardAmount: 10000, klataCommission: 1000, inventorShare: 9000 };
    } else if (id.includes('card') || id.includes('bancaire')) {
      return { rewardAmount: 10000, klataCommission: 1000, inventorShare: 9000 };
    } else if (id.includes('license') || id.includes('permis')) {
      return { rewardAmount: 7000, klataCommission: 700, inventorShare: 6300 };
    }
    return { rewardAmount: 7000, klataCommission: 700, inventorShare: 6300 };
  }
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
    userId: 'user-perdant-1',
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
    userId: 'user-inventeur-1',
    documentTypeId: 'license',
    ownerName: 'Koffi Konan Jean-Pierre',
    documentNumber: 'CI-07-98442',
    foundDate: '2026-07-08',
    foundPlace: 'Bouaké, Grand Marché',
    isFeePaid: true,
    status: 'En attente',
    createdAt: '2026-07-08T09:15:00Z'
  },
  {
    id: 'decouverte-yao',
    userId: 'user-inventeur-2',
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
    content: "J'ai trouvé une CNI par terre au marché d'Adjamé. En la déclarant sur Klata, le propriétaire m'a récompensé de 3 000 FCFA. J'ai déposé le document au commissariat et j'ai reçu mes fonds instantanément sur Wave.",
    rating: 5,
    date: '15/07/2026',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Awa'
  }
];
