/**
 * Appels à l'API KLATA, un par action métier. Les écrans passent par ces
 * fonctions ; les conversions sont dans conversion.ts.
 */
import { api, ApiError, dataUrlVersFichier, enregistrerJetons, Espace, estConnecte, jetonRefresh, Options, toutesLesPages } from './client';
import {
  ApiAgent,
  ApiAlerte,
  ApiCompte,
  ApiConnexion,
  ApiConsentement,
  ApiCorrespondance,
  ApiDecouverte,
  ApiDepot,
  ApiDossier,
  ApiDossierGuichet,
  ApiLienPaiement,
  ApiNotification,
  ApiPaiementFrais,
  ApiPerte,
  ApiPortefeuille,
  ApiPoste,
  ApiPropositionPack,
  ApiTarifPack,
  ApiRecherche,
  ApiReclamationGuichet,
  ApiRetrait,
  ApiSuivi,
  ApiSupervision,
  ApiInventaire,
  ApiTemoignage,
  ApiTypeDocument,
  ApiValidationRestitution,
  ApiPays,
  ApiLieu,
  ApiDistrict,
  ApiRegion,
  ApiDepartement,
  ApiSousPrefecture,
} from './types';

/** Routes du guichet : session de l'agent */
const AGENT: Options = { espace: 'agent' };

/**
 * Paiement simulé (confirmé par la route de simulation du backend, PAIEMENT_MODE=simulation) :
 * - VITE_PAIEMENT_SIMULE="true" : toujours simulé, y compris dans un build ;
 * - VITE_PAIEMENT_SIMULE="false" : jamais simulé, même avec le serveur de développement ;
 * - sans variable : simulé seulement avec le serveur de développement (import.meta.env.DEV).
 * Un build de production sans variable passe donc par le vrai paiement (Jèko).
 */
const PAIEMENT_SIMULE = import.meta.env.VITE_PAIEMENT_SIMULE as string | undefined;
const SIMULATION_PAIEMENT = PAIEMENT_SIMULE === 'true' || (PAIEMENT_SIMULE !== 'false' && import.meta.env.DEV);

// ---------------------------------------------------------------- compte

/** Connexion à un compte existant, ou création : le serveur refuse l'autre cas. */
export type ParcoursAuth = 'connexion' | 'inscription';

export const compte = {
  envoyerCode: (telephone: string, parcours: ParcoursAuth) =>
    api.post<{ message: string; otp?: string }>('/compte/otp/envoyer/', { telephone, parcours }, { auth: false }),

  async verifierCode(telephone: string, code: string, parcours: ParcoursAuth, espace: Espace = 'citoyen') {
    const reponse = await api.post<ApiConnexion>('/compte/otp/verifier/', { telephone, otp_code: code, parcours }, { auth: false });
    enregistrerJetons({ access: reponse.access, refresh: reponse.refresh }, espace);
    return reponse;
  },

  profil: () => api.get<ApiCompte>('/compte/profil/'),

  /** Complète le profil après l'inscription (nom, ville, adresse, pièce d'identité). */
  completerProfil(donnees: {
    prenom?: string;
    nom?: string;
    ville?: string;
    adresse?: string;
    recto?: string;
    verso?: string;
  }) {
    const formulaire = new FormData();
    if (donnees.prenom) formulaire.append('first_name', donnees.prenom);
    if (donnees.nom) formulaire.append('last_name', donnees.nom);
    if (donnees.ville) formulaire.append('ville', donnees.ville);
    if (donnees.adresse) formulaire.append('adresse', donnees.adresse);
    const recto = donnees.recto ? dataUrlVersFichier(donnees.recto, 'piece-recto') : null;
    const verso = donnees.verso ? dataUrlVersFichier(donnees.verso, 'piece-verso') : null;
    if (recto) formulaire.append('piece_identite_recto', recto);
    if (verso) formulaire.append('piece_identite_verso', verso);
    return api.patch<ApiCompte>('/compte/profil/', formulaire);
  },

  /** Enregistre l'acceptation des CGU dans cette version (preuve côté serveur). */
  consentir: (version: string) => api.post<ApiConsentement>('/compte/consentement/', { version }),

  /**
   * Supprime le compte (204). Refusé (400, message à afficher tel quel) tant
   * qu'un dossier est en cours, qu'un retrait attend ou que le solde n'est pas nul.
   */
  async supprimer() {
    await api.delete<void>('/compte/profil/');
    enregistrerJetons(null);
  },

  async deconnexion(espace: Espace = 'citoyen') {
    const refresh = jetonRefresh(espace);
    try {
      if (refresh) await api.post('/compte/deconnexion/', { refresh }, { espace });
    } finally {
      enregistrerJetons(null, espace);
    }
  },
};

// ---------------------------------------------------------------- documents

export interface NouvellePerte {
  typeDocument: string;
  nomProprietaire: string;
  numeroDocument?: string;
  dateNaissance?: string;
  lieuNaissance?: string;
  /** Passeport : code ISO alpha-2 du pays de délivrance */
  paysDelivrance?: string;
  /** Né(e) à l'étranger : code ISO alpha-2 du pays de naissance */
  paysNaissance?: string;
  infoComplementaire?: string;
  datePerte: string;
  lieuPerte: string;
  description?: string;
  /** Obligatoire sans compte */
  telephoneContact?: string;
}

export interface NouvelleDecouverte {
  typeDocument: string;
  nomSurDocument: string;
  numeroDocument?: string;
  /** Passeport : code ISO alpha-2 du pays de délivrance */
  paysDelivrance?: string;
  /** Date de naissance inscrite sur la pièce (AAAA-MM-JJ) : écarte les homonymes */
  dateNaissance?: string;
  infoComplementaire?: string;
  dateDecouverte: string;
  lieuDecouverte: string;
  description?: string;
  photoRecto?: string;
  photoVerso?: string;
}

export const documents = {
  types: () => api.get<ApiTypeDocument[]>('/document/types/', { auth: false }),

  mesPertes: () => toutesLesPages<ApiPerte>('/document/pertes/'),
  mesDecouvertes: () => toutesLesPages<ApiDecouverte>('/document/decouvertes/'),
  /** Tant qu'aucune demande n'est en cours : circonstances et précisions */
  modifierPerte: (id: string, champs: { date_perte?: string; lieu_perte?: string; description_perte?: string }) =>
    api.patch<ApiPerte>(`/document/pertes/${id}/`, champs),
  supprimerPerte: (id: string) => api.delete<void>(`/document/pertes/${id}/`),
  modifierDecouverte: (id: string, champs: { date_decouverte?: string; lieu_decouverte?: string; description?: string }) =>
    api.patch<ApiDecouverte>(`/document/decouvertes/${id}/`, champs),
  supprimerDecouverte: (id: string) => api.delete<void>(`/document/decouvertes/${id}/`),

  /** Suivi sans compte : numéro de suivi et téléphone laissé à la déclaration */
  suivi: (reference: string, telephone: string) =>
    api.post<ApiSuivi>('/document/pertes/suivi/', { reference, telephone }, { auth: false }),

  /** Pièces trouvées qui correspondent à mes pertes en recherche */
  correspondances: () => api.get<ApiCorrespondance[]>('/document/pertes/correspondances/'),

  declarerPerte: (perte: NouvellePerte) =>
    api.post<ApiPerte>('/document/pertes/', {
      type_document: perte.typeDocument,
      nom_proprietaire: perte.nomProprietaire,
      numero_document: perte.numeroDocument ?? '',
      date_naissance: perte.dateNaissance || null,
      lieu_naissance: perte.lieuNaissance ?? '',
      ...(perte.paysDelivrance ? { pays_delivrance: perte.paysDelivrance } : {}),
      ...(perte.paysNaissance ? { pays_naissance: perte.paysNaissance } : {}),
      info_complementaire: perte.infoComplementaire ?? '',
      date_perte: perte.datePerte,
      lieu_perte: perte.lieuPerte,
      description_perte: perte.description ?? '',
      ...(perte.telephoneContact ? { telephone_contact: perte.telephoneContact } : {}),
    }),

  declarerDecouverte(decouverte: NouvelleDecouverte) {
    const formulaire = new FormData();
    formulaire.append('type_document', decouverte.typeDocument);
    formulaire.append('nom_sur_document', decouverte.nomSurDocument);
    formulaire.append('numero_document', decouverte.numeroDocument ?? '');
    if (decouverte.paysDelivrance) formulaire.append('pays_delivrance', decouverte.paysDelivrance);
    if (decouverte.dateNaissance) formulaire.append('date_naissance', decouverte.dateNaissance);
    formulaire.append('info_complementaire', decouverte.infoComplementaire ?? '');
    formulaire.append('date_decouverte', decouverte.dateDecouverte);
    formulaire.append('lieu_decouverte', decouverte.lieuDecouverte);
    formulaire.append('description', decouverte.description ?? '');
    const recto = decouverte.photoRecto ? dataUrlVersFichier(decouverte.photoRecto, 'photo-recto') : null;
    const verso = decouverte.photoVerso ? dataUrlVersFichier(decouverte.photoVerso, 'photo-verso') : null;
    if (recto) formulaire.append('photo_document', recto);
    if (verso) formulaire.append('photo_document_verso', verso);
    return api.post<ApiDecouverte>('/document/decouvertes/', formulaire);
  },

  /**
   * Recherche publique : nom complet obligatoire, type et numéro facultatifs.
   * Connecté, le jeton est envoyé (le backend détaille alors lieu et date) ;
   * une session refusée ne bloque pas la recherche, refaite en visiteur.
   */
  async rechercher(nom: string, typeDocument?: string, numero?: string) {
    const corps = {
      nom_proprietaire: nom,
      ...(typeDocument ? { type_document: typeDocument } : {}),
      ...(numero ? { numero_document: numero } : {}),
    };
    if (!estConnecte()) return api.post<ApiRecherche>('/document/pertes/rechercher/', corps, { auth: false });
    try {
      return await api.post<ApiRecherche>('/document/pertes/rechercher/', corps);
    } catch (erreur) {
      if (erreur instanceof ApiError && erreur.status === 401) {
        return api.post<ApiRecherche>('/document/pertes/rechercher/', corps, { auth: false });
      }
      throw erreur;
    }
  },
};

// ---------------------------------------------------------------- paiements

/** Opérateur choisi par le payeur (Jèko l'envoie ensuite chez lui pour valider) */
export type MoyenPaiement = 'wave' | 'orange' | 'mtn' | 'moov' | 'djamo';

/**
 * Ouvre le paiement : redirection vers l'opérateur, qui renvoie ensuite sur
 * /espace?paiement=…&reference=… (voir paiements.verifier). En local, le paiement
 * est confirmé aussitôt, comme le ferait le prestataire.
 */
async function payer(lancement: Promise<ApiLienPaiement>) {
  const lien = await lancement;
  if (SIMULATION_PAIEMENT) {
    await api.post('/transaction/simulation/payer/', { reference: lien.reference });
  } else {
    window.location.assign(lien.lien_paiement);
  }
  return lien;
}

// ---------------------------------------------------------------- dossiers

export const dossiers = {
  mesDossiers: () => toutesLesPages<ApiDossier>('/transaction/transactions/'),

  /** « C'est ma pièce », avec une de mes déclarations de perte. */
  reclamer: (decouverteId: string, perteId: string) =>
    api.post<ApiDossier>('/transaction/transactions/reclamer/', {
      decouverte: Number(decouverteId),
      declaration_perte: Number(perteId),
    }),

  accorder: (id: string) => api.post<ApiDossier>(`/transaction/transactions/${id}/accorder_acces/`),
  refuser: (id: string) => api.post<ApiDossier>(`/transaction/transactions/${id}/refuser_acces/`),
  annuler: (id: string) => api.post<void>(`/transaction/transactions/${id}/annuler/`),

  payerRecompense: (id: string, moyen: MoyenPaiement, pourboire = 0) =>
    payer(api.post<ApiLienPaiement>(`/transaction/transactions/${id}/initier_sequestre/`, { pourboire, moyen })),

  planifierDepot: (id: string, posteId: string, date: string, heure: string) =>
    api.post<ApiDossier>(`/transaction/transactions/${id}/planifier_depot/`, {
      commissariat: Number(posteId),
      date,
      heure,
    }),

  signerDecharge: (jeton: string) =>
    api.post<{ message: string; commissariat: string }>('/commissariat/decharges/signer/', { jeton }),

  propositionsPack: () => api.get<ApiPropositionPack[]>('/transaction/packs/propositions/'),
  /** Grille publique du pack, lue dans la configuration du serveur */
  tarifPack: () => api.get<ApiTarifPack>('/transaction/packs/tarif/', { auth: false }),
  creerPack: (ids: string[]) => api.post<{ id: number }>('/transaction/packs/', { dossiers: ids.map(Number) }),
  payerPack: (id: string, moyen: MoyenPaiement) =>
    payer(api.post<ApiLienPaiement>(`/transaction/packs/${id}/payer/`, { moyen })),
  /** Défait le pack avant paiement : chaque pièce retrouve son tarif unitaire */
  dissoudrePack: (id: string) => api.post<void>(`/transaction/packs/${id}/dissoudre/`),
};

// ---------------------------------------------------------------- frais d'annonce

export const frais = {
  /** Frais d'annonce (100 FCFA) pour une ou plusieurs pièces trouvées. */
  async payer(decouverteIds: string[], moyen: MoyenPaiement) {
    const paiement = await api.post<ApiPaiementFrais>('/transaction/paiements/', {
      declarations: decouverteIds.map(Number),
    });
    return payer(api.post<ApiLienPaiement>(`/transaction/paiements/${paiement.id}/initier_paiement/`, { moyen }));
  },
};

// ---------------------------------------------------------------- retour de paiement

export const paiements = {
  /**
   * Statut réel d'un paiement, relu chez le prestataire au retour du payeur
   * (la page de retour ne prouve rien) : en_attente, reussi, echoue ou doublon.
   */
  verifier: (reference: string) =>
    api.post<{ reference: string; statut: 'en_attente' | 'reussi' | 'echoue' | 'doublon' }>(
      '/transaction/verifier-paiement/',
      { reference },
    ),
};

// ---------------------------------------------------------------- argent

export const argent = {
  portefeuille: () => api.get<ApiPortefeuille>('/transaction/portefeuille/'),
  retraits: () => toutesLesPages<ApiRetrait>('/transaction/retraits/'),
  /**
   * Retrait. Vers un autre numéro que celui du compte, `code` (6 chiffres, reçu
   * par SMS sur le téléphone du compte) est exigé : sinon 400 { code: [...] }.
   */
  retirer: (montant: number, operateur: string, telephone: string, code?: string) =>
    api.post<ApiRetrait>('/transaction/retraits/', {
      montant: String(montant),
      operateur,
      telephone,
      ...(code ? { code } : {}),
    }),
  /** Envoie par SMS, au téléphone du compte, le code qui autorise un retrait vers un autre numéro. */
  codeRetrait: () => api.post<{ detail?: string }>('/transaction/retraits/code/'),
};

// ---------------------------------------------------------------- notifications

export const notifications = {
  liste: () => toutesLesPages<ApiNotification>('/notification/'),
  toutMarquerLu: () => api.post<{ nombre: number }>('/notification/tout_marquer_lu/'),
};

// ---------------------------------------------------------------- témoignages

export const temoignages = {
  liste: () => api.get<{ results: ApiTemoignage[] }>('/temoignages/', { auth: false }).then(r => r.results),
  publier: (dossierId: string, note: number, texte: string) =>
    api.post<ApiTemoignage>('/temoignages/', { dossier: Number(dossierId), note, texte }),
};

// ---------------------------------------------------------------- commissariat

export const commissariat = {
  postes: (proche?: { latitude: number; longitude: number }) =>
    api.get<ApiPoste[]>(
      `/commissariat/postes/?ouverts=1${proche ? `&proche=${proche.latitude},${proche.longitude}` : ''}`,
      { auth: false },
    ),
  /** Horaires de dépôt, et jours fériés des 60 prochains jours (dates AAAA-MM-JJ) */
  creneaux: () =>
    api.get<{ semaine: string[]; week_end: string[]; jours_feries?: string[] }>('/transaction/transactions/creneaux/'),

  // Espace agent : session de l'agent

  /** Connexion au guichet par matricule et mot de passe ; ouvre la session de l'agent. */
  async connexion(matricule: string, motDePasse: string) {
    const reponse = await api.post<{ access: string; refresh: string; agent: ApiAgent }>(
      '/commissariat/connexion/',
      { matricule, mot_de_passe: motDePasse },
      { auth: false },
    );
    enregistrerJetons({ access: reponse.access, refresh: reponse.refresh }, 'agent');
    return reponse.agent;
  },
  changerMotDePasse: (actuel: string, nouveau: string) =>
    api.post<ApiAgent>('/commissariat/mot-de-passe/', { actuel, nouveau }, AGENT),
  moi: () => api.get<ApiAgent>('/commissariat/moi/', AGENT),
  registre: () => toutesLesPages<ApiDepot>('/commissariat/depots/', AGENT),
  dossier: (code: string) => api.get<ApiDossierGuichet>(`/commissariat/dossiers/${encodeURIComponent(code)}/`, AGENT),
  deposer(code: string, etat: string, numeroPieceDeposant: string, photo?: string) {
    const formulaire = new FormData();
    formulaire.append('code_dossier', code);
    formulaire.append('etat', etat);
    formulaire.append('numero_piece_deposant', numeroPieceDeposant);
    formulaire.append('identite_verifiee', 'true');
    formulaire.append('piece_conforme', 'true');
    const fichier = photo ? dataUrlVersFichier(photo, 'depot') : null;
    if (fichier) formulaire.append('photo', fichier);
    return api.post<ApiDepot>('/commissariat/depots/', formulaire, AGENT);
  },
  ouvrirRestitution: (codeRetrait: string) =>
    api.post<ApiReclamationGuichet>('/commissariat/reclamations/', { code_retrait: codeRetrait }, AGENT),
  validerRestitution: (id: number, numeroPieceProprietaire: string) =>
    api.post<ApiValidationRestitution>(
      `/commissariat/reclamations/${id}/valider/`,
      { numero_piece_proprietaire: numeroPieceProprietaire, identite_verifiee: true },
      AGENT
    ),
  statutRestitution: (id: number) =>
    api.get<{ statut: string; decharge_signee: boolean }>(`/commissariat/reclamations/${id}/statut/`, AGENT),
  declarerNonConforme: (id: number, remarque: string) =>
    api.post<{ statut: string }>(`/commissariat/reclamations/${id}/non-conforme/`, { remarque }, AGENT),
  confirmerRestitution: (id: number) =>
    api.post<{ date_restitution: string }>(`/commissariat/reclamations/${id}/confirmer-scan/`, undefined, AGENT),
  alertes: () => toutesLesPages<ApiAlerte>('/commissariat/alertes/', AGENT),
  creerAlerte: (alerte: {
    type_document: string;
    nom_proprietaire: string;
    motif: string;
    gravite: string;
    lieu_perte?: string;
    est_vol?: boolean;
  }) =>
    api.post<ApiAlerte>('/commissariat/alertes/', alerte, AGENT),
  localiserAlerte: (id: string) => api.post<ApiAlerte>(`/commissariat/alertes/${id}/localiser/`, undefined, AGENT),
  inventaires: () => api.get<ApiInventaire[]>('/commissariat/inventaires/', AGENT),
  faireInventaire: (presents: number[], commentaire = '') =>
    api.post<ApiInventaire>('/commissariat/inventaires/', { presents, commentaire }, AGENT),
};

// ---------------------------------------------------------------- localisation

const PUBLIC: Options = { auth: false };

type Liste<T> = T[] | { results?: T[] };

/** Le contrat annonce des listes non paginées ; une page DRF est acceptée par prudence. */
const enListe = <T,>(reponse: Liste<T>): T[] => (Array.isArray(reponse) ? reponse : reponse.results ?? []);

const parent = (cle: string, valeur?: number) => (valeur !== undefined ? `?${cle}=${valeur}` : '');

const CLE_PAYS = 'klata.pays.v1';
let paysEnCours: Promise<ApiPays[]> | null = null;
const lieuxEnCache = new Map<string, ApiLieu[]>();

const paysMemorises = (): ApiPays[] | null => {
  try {
    const brut = localStorage.getItem(CLE_PAYS);
    const liste: unknown = brut ? JSON.parse(brut) : null;
    if (
      Array.isArray(liste) &&
      liste.length > 0 &&
      liste.every(p => typeof p?.code === 'string' && typeof p?.nom === 'string')
    ) {
      return liste as ApiPays[];
    }
  } catch {
    // Stockage indisponible ou illisible : on recharge depuis l'API
  }
  return null;
};

export const localisation = {
  /**
   * Pays ISO 3166-1 (liste fixe) : chargée une seule fois, gardée en mémoire et
   * dans le navigateur. Un échec n'est pas mémorisé : l'appel suivant réessaie.
   */
  pays(): Promise<ApiPays[]> {
    if (!paysEnCours) {
      const memorises = paysMemorises();
      paysEnCours = memorises
        ? Promise.resolve(memorises)
        : api
            .get<Liste<ApiPays>>('/localisation/pays/', PUBLIC)
            .then(reponse => {
              const liste = enListe(reponse);
              if (liste.length === 0) throw new Error('Liste des pays vide.');
              try {
                localStorage.setItem(CLE_PAYS, JSON.stringify(liste));
              } catch {
                // Stockage plein ou indisponible : le cache en mémoire suffit
              }
              return liste;
            })
            .catch(erreur => {
              paysEnCours = null;
              throw erreur;
            });
    }
    return paysEnCours;
  },

  /** Villes, communes et sous-préfectures dont le nom correspond à `q` (2 caractères au moins, 20 résultats au plus). */
  async lieux(q: string): Promise<ApiLieu[]> {
    const texte = q.trim();
    if (texte.length < 2) return [];
    const cle = texte.toLocaleLowerCase('fr');
    const connu = lieuxEnCache.get(cle);
    if (connu) return connu;
    const liste = enListe(await api.get<Liste<ApiLieu>>(`/localisation/lieux/?q=${encodeURIComponent(texte)}`, PUBLIC));
    lieuxEnCache.set(cle, liste);
    return liste;
  },

  districts: () => api.get<Liste<ApiDistrict>>('/localisation/districts/', PUBLIC).then(enListe),
  regions: (district?: number) =>
    api.get<Liste<ApiRegion>>(`/localisation/regions/${parent('district', district)}`, PUBLIC).then(enListe),
  departements: (region?: number) =>
    api.get<Liste<ApiDepartement>>(`/localisation/departements/${parent('region', region)}`, PUBLIC).then(enListe),
  sousPrefectures: (departement?: number) =>
    api
      .get<Liste<ApiSousPrefecture>>(`/localisation/sous-prefectures/${parent('departement', departement)}`, PUBLIC)
      .then(enListe),
};

// ---------------------------------------------------------------- équipe KLATA

export const supervision = {
  tableau: () => api.get<ApiSupervision>('/supervision/'),
};
