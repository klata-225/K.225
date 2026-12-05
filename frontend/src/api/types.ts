/**
 * Formes des données renvoyées par l'API KLATA (snake_case, montants en
 * chaînes décimales, dates ISO). Les écrans n'utilisent pas ces types
 * directement : voir conversion.ts.
 */

export interface ApiTypeDocument {
  id: number;
  nom: 'CNI' | 'PASSEPORT' | 'PERMIS' | 'CARTE_BANCAIRE' | 'ATTESTATION' | 'CARTE_GRISE';
  slug: string;
  description: string;
  montant_recompense: string;
  commission_klata: string;
  /** Part du commissariat qui garde puis restitue la pièce */
  part_police: string;
  montant_inventeur: string;
  /** Nom affiché (« Carte grise ») */
  libelle?: string;
  /** part_police + commission_klata */
  part_klata_brute?: string;
  /** Prix de la pièce dans un pack (« 0.00 » : tarif unitaire) */
  prix_pack?: string;
  active?: boolean;
}

/** Grille publique du pack (/transaction/packs/tarif/), en FCFA entiers : le pack au plafond (prix maximum) */
export interface ApiTarifPack {
  nombre_minimum: number;
  montant_recompense: number;
  montant_inventeur: number;
  part_police: number;
  commission_klata: number;
  part_klata_brute: number;
}

export interface ApiCompte {
  id: number;
  telephone: string;
  first_name: string;
  last_name: string;
  nom_complet: string;
  ville: string;
  adresse: string;
  is_verified: boolean;
  identite_verifiee: boolean;
  is_staff: boolean;
  piece_identite_recto: string | null;
  piece_identite_verso: string | null;
  /**
   * Consentement aux CGU : version acceptée par ce compte (null si jamais),
   * date d'acceptation, et version en vigueur. Absents tant que le backend ne
   * les expose pas : le consentement reste alors local.
   */
  cgu_version?: string | null;
  cgu_acceptees_le?: string | null;
  cgu_version_courante?: string | null;
}

/** POST /compte/consentement/ (201) */
export interface ApiConsentement {
  version: string;
  accepte_le: string;
}

export interface ApiConnexion {
  message: string;
  access: string;
  refresh: string;
  declarations_rattachees: number;
}

export type StatutPerte = 'en_recherche' | 'match_trouve' | 'en_verification' | 'confirme' | 'cloture';
export type StatutDecouverte = 'en_attente' | 'matche' | 'cloture';

export interface ApiPerte {
  id: number;
  perdant: number | null;
  telephone_contact: string;
  numero_verifie: boolean;
  type_document: number;
  type_document_detail: ApiTypeDocument;
  numero_document: string;
  nom_proprietaire: string;
  date_naissance: string | null;
  lieu_naissance: string;
  /** Codes ISO 3166-1 alpha-2, facultatifs */
  pays_delivrance?: string | null;
  pays_naissance?: string | null;
  info_complementaire: string;
  date_perte: string;
  lieu_perte: string;
  description_perte: string;
  statut: StatutPerte;
  reference_suivi: string;
  created_at: string;
}

export interface ApiDecouverte {
  id: number;
  inventeur: number;
  type_document: number;
  type_document_detail: ApiTypeDocument;
  numero_document: string;
  nom_sur_document: string;
  /** Code ISO 3166-1 alpha-2, facultatif (passeport) */
  pays_delivrance?: string | null;
  info_complementaire: string;
  date_decouverte: string;
  lieu_decouverte: string;
  description: string;
  photo_document: string | null;
  photo_document_verso: string | null;
  frais_payes: boolean;
  statut: StatutDecouverte;
  created_at: string;
}

/**
 * Résultat de la recherche publique. Pour un visiteur non connecté, le backend
 * ne renvoie ni le lieu ni la date de découverte, ni les noms approchants :
 * ces champs sont donc facultatifs.
 */
export interface ApiResultatRecherche {
  id: number;
  type_document: string;
  date_decouverte?: string | null;
  lieu_decouverte?: string | null;
  /** Nom proche, pas identique : à vérifier */
  approchant?: boolean;
}

export interface ApiRecherche {
  correspondance: boolean;
  message: string;
  resultats: ApiResultatRecherche[];
}

export interface ApiDossier {
  id: number;
  role: 'perdant' | 'inventeur' | 'admin' | null;
  statut_acces: 'demande' | 'accorde' | 'refuse';
  declaration_perte: number | null;
  declaration_perte_detail: {
    id: number;
    type_document: string;
    nom_proprietaire: string;
    date_naissance: string | null;
    lieu_naissance: string;
    date_perte: string;
    lieu_perte: string;
    description_perte: string;
    statut: StatutPerte;
  } | null;
  declaration_decouverte: number | null;
  declaration_decouverte_detail: {
    id: number;
    type_document: string;
    date_decouverte: string;
    lieu_decouverte: string;
    description: string;
    statut: StatutDecouverte;
    // Seulement pour l'inventeur, ou pour le propriétaire après l'accord
    nom_sur_document?: string;
    numero_document?: string;
    photo_document?: string | null;
    photo_document_verso?: string | null;
  } | null;
  montant_recompense: string;
  commission_klata: string;
  part_police: string;
  montant_inventeur: string;
  pourboire: string;
  score_correspondance: number;
  statut: 'en_attente' | 'en_sequestre' | 'libere' | 'rembourse' | 'echoue';
  date_paiement: string | null;
  etape: 1 | 2 | 3 | 4;
  code_depot: string | null;
  code_retrait: string | null;
  date_limite_depot: string | null;
  rendez_vous: { commissariat_id: number; commissariat: string; adresse: string; date: string } | null;
  depot: {
    statut: 'en_garde' | 'restituee' | 'litige';
    commissariat: string;
    adresse: string;
    telephone: string;
    horaires: string;
    date_depot: string;
    date_restitution: string | null;
  } | null;
  date_liberation: string | null;
  lot: number | null;
  temoignage_laisse: boolean;
  created_at: string;
}

export interface ApiLienPaiement {
  lien_paiement: string;
  reference: string;
  montant: string;
  message: string;
}

export interface ApiPoste {
  id: number;
  code: string;
  nom: string;
  numero_arrondissement: number | null;
  libelle: string;
  ville: string;
  commune: string | null;
  quartier: string;
  adresse: string;
  telephone: string;
  latitude: string | null;
  longitude: string | null;
  horaires_semaine: string;
  horaires_weekend: string;
  ouvert: boolean;
  ouvert_weekend: boolean;
  distance_km: number | null;
}

export interface ApiPortefeuille {
  disponible: string;
  a_venir: string;
  total_gagne: string;
  total_retire: string;
  retraits_en_cours: string;
  retrait_minimum: string;
}

export interface ApiRetrait {
  id: number;
  montant: string;
  operateur: 'wave' | 'orange' | 'mtn';
  telephone: string;
  statut: 'demande' | 'paye' | 'rejete';
  motif_rejet?: string;
  created_at: string;
}

export interface ApiNotification {
  id: number;
  titre: string;
  message: string;
  type_notif: string;
  canal: string;
  is_read: boolean;
  created_at: string;
}

/** Pièce trouvée qui correspond à une de mes pertes (ni nom ni numéro) */
export interface ApiCorrespondance {
  perte: number;
  decouverte: number;
  type_document: string;
  date_decouverte: string;
  lieu_decouverte: string;
}

/** Pack possible : pièces trouvées par une même personne, payables en une fois */
export interface ApiPropositionPack {
  dossiers: number[];
  montant_pack: number;
  montant_unitaire_total: number;
  /** Pourboires déjà ajoutés, compris dans les deux montants ci-dessus */
  pourboires?: number;
}

export interface ApiTemoignage {
  id: number;
  nom: string;
  role: 'PROPRIETAIRE' | 'INVENTEUR';
  type_document: string | null;
  note: number;
  texte: string;
  created_at: string;
}

export interface ApiPaiementFrais {
  id: number;
  declarations: number[];
  montant: string;
  statut: 'en_attente' | 'paye' | 'echoue' | 'rembourse';
}

// ---------------------------------------------------------------- commissariat

export interface ApiAgent {
  id: number;
  matricule: string;
  nom: string;
  grade: string;
  grade_libelle: string;
  telephone: string;
  commissariat: ApiPoste;
  /** Mot de passe donné par KLATA, à changer avant d'accéder au guichet */
  mot_de_passe_provisoire: boolean;
}

export interface ApiDepot {
  id: number;
  code_depot: string;
  type_document: string;
  numero_document: string;
  /** Nom déclaré par le perdant */
  nom_proprietaire: string;
  /** Nom écrit sur la pièce, recopié par la personne qui l'a trouvée */
  nom_sur_document: string;
  lieu_decouverte: string;
  /** AAAA-MM-JJ */
  date_decouverte: string | null;
  deposant_nom: string;
  deposant_telephone: string;
  numero_piece_deposant: string;
  etat_piece: 'bon' | 'abime' | 'tres_abime';
  etat_piece_libelle: string;
  photo_depot: string | null;
  statut: 'en_garde' | 'restituee' | 'litige' | 'transferee';
  commissariat: string;
  agent_depot: string;
  date_depot: string;
  agent_restitution: string | null;
  date_restitution: string | null;
}

export interface ApiDossierGuichet {
  id: number;
  code_depot: string | null;
  etape: number;
  statut: string;
  document: {
    type_document: string;
    nom_sur_document: string;
    numero_document: string;
    lieu_decouverte: string;
    description: string;
  };
  // Montré seulement à la restitution (code RET)
  proprietaire: {
    nom: string;
    date_naissance: string | null;
    lieu_naissance: string;
    date_perte: string | null;
    lieu_perte: string;
    telephone: string;
  } | null;
  deposant: { nom: string; telephone: string };
  rendez_vous: { commissariat: string | null; date: string | null };
  date_limite_depot: string | null;
  depot: ApiDepot | null;
}

export interface ApiValidationRestitution {
  qr_code_token: string;
  expire_le: string;
}

export interface ApiReclamationGuichet {
  id: number;
  statut: string;
  commissariat: { nom: string; adresse: string };
  dossier: ApiDossierGuichet;
}

export interface ApiAlerte {
  id: number;
  code: string;
  type_document: string;
  nom_proprietaire: string;
  date_perte: string;
  lieu_perte: string;
  motif: string;
  gravite: 'CRITIQUE' | 'HAUTE' | 'MOYENNE';
  statut: 'active' | 'en_cours' | 'localise';
  est_vol: boolean;
  recompense: number;
  agent: string;
  created_at: string;
}

export interface ApiSuivi {
  reference: string;
  type_document: string;
  statut: StatutPerte;
  statut_libelle: string;
  date_perte: string;
  declaree_le: string;
  compte_cree: boolean;
  pieces_correspondantes: number;
}

export interface ApiInventaire {
  id: number;
  date?: string;
  agent?: string;
  pieces_attendues: number;
  manquants: number[];
  conforme: boolean;
}

// ---------------------------------------------------------------- localisation (/localisation/, public)

/** Pays ISO 3166-1, liste fixe triée par nom */
export interface ApiPays {
  /** Alpha-2 : « CI » */
  code: string;
  /** Alpha-3 : « CIV » */
  code_alpha3: string;
  nom: string;
}

/** Suggestion de lieu en Côte d'Ivoire (recherche ?q=, 20 au plus) */
export interface ApiLieu {
  type: 'ville' | 'commune' | 'sous_prefecture';
  id: number;
  nom: string;
  /** Nom désambiguïsé : « Bouaké (Gbêkê) » */
  libelle: string;
  region: string | null;
}

// Découpage administratif : district → région → département → sous-préfecture.
// Forme supposée (le contrat ne la précise pas) : identifiant, nom, parent.
export interface ApiDistrict {
  id: number;
  nom: string;
}

export interface ApiRegion {
  id: number;
  nom: string;
  district?: number | null;
}

export interface ApiDepartement {
  id: number;
  nom: string;
  district?: number | null;
  /** Peut manquer (départements rattachés directement à un district autonome) */
  region?: number | null;
}

export interface ApiSousPrefecture {
  id: number;
  nom: string;
  departement?: number | null;
}

export interface ApiSupervision {
  genere_le: string;
  indicateurs: {
    pertes_declarees: number;
    pieces_trouvees: number;
    dossiers: number;
    dossiers_payes: number;
    restitutions: number;
    remboursements: number;
    taux_restitution: number | null;
    delai_moyen_restitution_heures: number | null;
    commissions_encaissees: number;
    recompenses_versees: number;
    /** Parts de la police des pièces rendues, pas encore reversées aux commissariats */
    parts_police_dues: number;
    parts_police_versees: number;
    sommes_en_sequestre: number;
    restitutions_30_jours: number;
  };
  a_traiter: {
    retraits_en_attente: number;
    retraits_montant: number;
    identites_a_verifier: number;
    sms_abandonnes: number;
    ecarts_paiement: number;
    depots_en_litige: number;
    reversements_police_a_verser: number;
    comptes_a_risque: { compte: number; telephone: string; score: number; raisons: string[] }[];
  };
  postes: {
    id: number;
    code: string;
    libelle: string;
    part_police_due: number;
    en_garde: number;
    en_garde_plus_7_jours: number;
    depots_30_jours: number;
    restitutions_30_jours: number;
    agents_actifs: number;
    derniere_activite: string | null;
    dernier_inventaire: string | null;
  }[];
  dossiers_en_retard: { dossier: number; code_depot: string; date_limite_depot: string; depassee: boolean }[];
}
