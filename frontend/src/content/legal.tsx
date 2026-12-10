import React from 'react';
import {
  Scale,
  Clock,
  Banknote,
  Building2,
  QrCode,
  BadgeAlert,
  EyeOff,
  Database,
  Trash2,
  ShieldAlert,
  UserX,
  Fingerprint,
  FileText,
  ShieldCheck,
  AlertTriangle,
  UserCog,
  Info,
} from 'lucide-react';

export type LegalTab = 'cgu' | 'privacy' | 'antifraud';

/** Émis quand l'utilisateur accepte les CGU, pour masquer la bannière de consentement. */
export const CGU_ACCEPTED_EVENT = 'klata:cgu-accepted';

export interface LegalArticle {
  id: string;
  title: string;
  icon: React.ElementType;
  body: React.ReactNode;
}

export interface LegalDocument {
  id: LegalTab;
  label: string;
  shortLabel: string;
  icon: React.ElementType;
  title: string;
  summary: string;
  articles: LegalArticle[];
}

const Callout = ({ tone = 'warning', children }: { tone?: 'warning' | 'info'; children: React.ReactNode }) => (
  <div
    className={`flex items-start gap-3 p-4 rounded-2xl border text-sm ${
      tone === 'warning' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-indigo-50 border-indigo-100 text-indigo-900'
    }`}
  >
    <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${tone === 'warning' ? 'text-amber-600' : 'text-indigo-500'}`} aria-hidden="true" />
    <div>{children}</div>
  </div>
);

/**
 * Mention légale obligatoire pas encore fournie : affichée telle quelle, bien
 * visible, pour qu'aucune information ne soit inventée.
 */
const ACompleter = ({ children }: { children: React.ReactNode }) => (
  <mark className="px-1 rounded bg-amber-100 text-amber-900 font-medium">[À compléter : {children}]</mark>
);

/** Attribution des données de localisation (licence ODbL) */
export const OSM_ATTRIBUTION = '© contributeurs OpenStreetMap';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    id: 'cgu',
    label: "Conditions générales d'utilisation",
    shortLabel: 'CGU',
    icon: FileText,
    title: "Conditions générales d'utilisation",
    summary: 'Les règles qui encadrent la déclaration, le dépôt, le séquestre et la restitution des documents sur KLATA.',
    articles: [
      {
        id: 'art-1',
        title: 'Préambule, objet et qualité des parties',
        icon: Scale,
        body: (
          <>
            <p>
              Les présentes <strong>Conditions générales d'utilisation (CGU)</strong> définissent les règles, droits et obligations encadrant l'utilisation de la plateforme <strong>KLATA</strong> (ci-après « la Plateforme »).
            </p>
            <p>
              KLATA opère en qualité de <strong>tiers de confiance technologique et financier</strong>, spécialisé dans la mise en relation sécurisée, la vérification d'authenticité et la restitution assistée par les forces de l'ordre des documents d'identification officiels (cartes nationales d'identité, passeports, permis de conduire, cartes grises, attestations d'identité, cartes bancaires) égarés sur le territoire de la République de Côte d'Ivoire.
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {[
                ["L'inventeur", 'Le citoyen ayant trouvé la pièce, qui procède à sa déclaration et à son dépôt légal sous 48 h.'],
                ['Le propriétaire', 'Le titulaire légitime du document égaré, qui le réclame et consigne la récompense sous séquestre.'],
                ["L'officier de police", "L'autorité publique assermentée qui constate l'échange physique et certifie la décharge officielle."],
              ].map(([term, def]) => (
                <div key={term} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                  <dt className="font-semibold text-slate-900">{term}</dt>
                  <dd className="mt-1 text-sm text-slate-600 leading-relaxed">{def}</dd>
                </div>
              ))}
            </dl>
          </>
        ),
      },
      {
        id: 'art-2',
        title: "Obligations de l'inventeur et dépôt sous 48 h ouvrées",
        icon: Clock,
        body: (
          <>
            <p>Tout utilisateur découvrant un document officiel appartenant à un tiers s'engage à :</p>
            <ul>
              <li>
                <strong>déposer physiquement le document dans un délai maximal de 48 heures ouvrées</strong> (hors week-ends et jours fériés) dans l'un des commissariats partenaires référencés sur l'application ;
              </li>
              <li>
                <strong>ne réclamer aucune somme d'argent directe</strong>, compensation illicite ou transaction informelle en dehors du système de gratification sous séquestre prévu par KLATA ;
              </li>
              <li>
                présenter à l'agent de service le <strong>code de dépôt</strong> reçu par SMS et dans son espace KLATA, et conserver le reçu de dépôt ;
              </li>
              <li>ne divulguer aucune photo intégrale ni donnée confidentielle sur les réseaux sociaux.</li>
            </ul>
            <Callout>
              <strong>Avertissement légal :</strong> la rétention prolongée d'un document administratif appartenant à autrui sans dépôt aux autorités constitue une infraction de recel ou d'appropriation frauduleuse passible de poursuites pénales.
            </Callout>
          </>
        ),
      },
      {
        id: 'art-3',
        title: 'Séquestre financier et répartition des récompenses',
        icon: Banknote,
        body: (
          <>
            <p>
              Afin d'éliminer toute tentative d'extorsion et de garantir la solvabilité des transactions, KLATA applique un mécanisme strict de <strong>consignation sous séquestre électronique</strong> (paiement par Mobile Money).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/50">
                <p className="font-display text-3xl font-semibold text-emerald-800">83&nbsp;%</p>
                <p className="mt-1 font-semibold text-slate-900">Gratification de l'inventeur</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Créditée sur le solde KLATA de l'inventeur après la remise (QR code de décharge). L'inventeur en demande ensuite le retrait vers son Mobile Money ; les retraits sont traités par l'équipe KLATA.
                </p>
              </div>
              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50">
                <p className="font-display text-3xl font-semibold text-slate-800">10&nbsp;%</p>
                <p className="mt-1 font-semibold text-slate-900">Soutien au commissariat</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Versé au fonds social du commissariat qui garde et remet la pièce.
                </p>
              </div>
              <div className="p-5 rounded-2xl border border-indigo-100 bg-indigo-50/50">
                <p className="font-display text-3xl font-semibold text-indigo-600">7&nbsp;%</p>
                <p className="mt-1 font-semibold text-slate-900">Frais de service KLATA</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Couvrent l'infrastructure, la vérification d'identité, la sécurisation bancaire et l'assistance.
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Répartition d'une carte nationale d'identité (3&nbsp;000&nbsp;F). Chaque type de pièce a son
              propre barème, publié sur la page Tarifs.
            </p>
            <p>
              <strong>Remboursement :</strong> si la pièce déclarée s'avère non conforme ou n'est pas déposée dans les délais, l'intégralité des fonds consignés est remboursée au propriétaire, sans pénalité. Le remboursement est traité par l'équipe KLATA : il n'est pas instantané.
            </p>
          </>
        ),
      },
      {
        id: 'art-4',
        title: 'Protocole de restitution au commissariat',
        icon: Building2,
        body: (
          <>
            <p>La remise du document s'effectue exclusivement au guichet du commissariat partenaire où la pièce a été déposée :</p>
            <ol>
              <li>Le propriétaire se présente au guichet avec une pièce d'identité et son <strong>code de retrait</strong>, reçu par SMS et dans son espace KLATA.</li>
              <li>L'officier ouvre le dossier, compare le document avec les informations enregistrées et vérifie l'identité du propriétaire.</li>
              <li>L'officier affiche le <strong>QR code de décharge</strong> ; le propriétaire le scanne depuis son compte KLATA.</li>
              <li>L'officier remet la pièce en main propre et confirme la restitution.</li>
            </ol>
          </>
        ),
      },
      {
        id: 'art-5',
        title: 'QR code de décharge et clôture définitive',
        icon: QrCode,
        body: (
          <>
            <p>
              Le scan du <strong>QR code de décharge</strong> par le compte du propriétaire, valable 10 minutes, constitue la <strong>preuve de la remise matérielle</strong>.
            </p>
            <p>
              La confirmation de l'officier qui suit clôture définitivement le dossier et libère la récompense sur le solde KLATA de l'inventeur. Le versement vers son compte Mobile Money a lieu sur sa demande de retrait, traitée par l'équipe KLATA : il n'est pas automatique.
            </p>
          </>
        ),
      },
      {
        id: 'art-6',
        title: 'Déclarations frauduleuses, sanctions et loi applicable',
        icon: BadgeAlert,
        body: (
          <>
            <p>
              Toute tentative d'usurpation d'identité, de fausse déclaration de perte ou de falsification de document entraîne le bannissement immédiat du compte et la transmission des journaux de connexion (adresses IP, numéros de téléphone, enregistrements) aux services de la Police judiciaire et de la Plateforme de lutte contre la cybercriminalité (PLCC).
            </p>
            <p>
              Les présentes CGU sont régies par le droit ivoirien et les actes uniformes de l'OHADA. Tout différend non résolu à l'amiable sera soumis à la juridiction compétente du Tribunal d'Abidjan.
            </p>
          </>
        ),
      },
      {
        id: 'art-7',
        title: 'Mentions légales',
        icon: Info,
        body: (
          <>
            <dl className="space-y-2">
              <div>
                <dt className="font-semibold text-slate-900">Éditeur de la plateforme</dt>
                <dd>
                  <ACompleter>raison sociale, forme juridique, capital, numéro RCCM, siège social</ACompleter>
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900">Directeur de la publication</dt>
                <dd>
                  <ACompleter>nom et qualité</ACompleter>
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900">Hébergement</dt>
                <dd>
                  <ACompleter>nom, adresse et téléphone de l'hébergeur</ACompleter>
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900">Contact</dt>
                <dd>
                  <ACompleter>adresse électronique et téléphone du service client</ACompleter>
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900">Données de localisation</dt>
                <dd>
                  Les listes de villes, communes et lieux utilisent des données{' '}
                  <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer" className="underline">
                    {OSM_ATTRIBUTION}
                  </a>
                  , disponibles sous licence ODbL.
                </dd>
              </div>
            </dl>
          </>
        ),
      },
    ],
  },
  {
    id: 'privacy',
    label: 'Protection des données',
    shortLabel: 'Données',
    icon: ShieldCheck,
    title: 'Protection des données personnelles',
    summary: "Comment KLATA traite vos données, au regard de la loi n° 2013-450 relative à la protection des données à caractère personnel en Côte d'Ivoire.",
    articles: [
      {
        id: 'priv-0',
        title: 'Responsable du traitement et formalités',
        icon: Scale,
        body: (
          <>
            <p>
              Le responsable du traitement est l'éditeur de KLATA : <ACompleter>raison sociale et adresse</ACompleter>.
            </p>
            <p>
              Formalité auprès de l'Autorité de protection (ARTCI) : <ACompleter>numéro et date du récépissé de déclaration ou de l'autorisation, une fois obtenus</ACompleter>.
            </p>
          </>
        ),
      },
      {
        id: 'priv-1',
        title: 'Masquage et floutage automatique',
        icon: EyeOff,
        body: (
          <p>
            Pour prévenir toute usurpation d'identité, les numéros complets des pièces (numéro de CNI, numéro de passeport, date de naissance complète) ne sont <strong>jamais affichés publiquement</strong>. Seuls les derniers caractères sont visibles, sous forme masquée (ex. <code>CI 00****92</code>).
          </p>
        ),
      },
      {
        id: 'priv-2',
        title: 'Traitement et stockage des données',
        icon: Database,
        body: (
          <p>
            Les données collectées (nom, prénoms, numéro de téléphone vérifié par OTP) sont exclusivement utilisées pour la mise en relation et la gestion du séquestre. Elles ne sont jamais cédées, vendues ou louées à des tiers à des fins publicitaires.
          </p>
        ),
      },
      {
        id: 'priv-3',
        title: 'Conservation et suppression des données',
        icon: Trash2,
        body: (
          <>
            <p>
              Les numéros de pièces enregistrés sont chiffrés dans notre base de données. <strong>Un an après la clôture
              d'un dossier</strong>, tout ce qui permet de vous identifier est supprimé : nom, téléphone, numéro de la
              pièce, date et lieu de naissance, description et photos.
            </p>
            <p>
              Une déclaration de perte restée <strong>sans suite pendant un an</strong> est close et ses informations
              supprimées. Vous êtes prévenu 15 jours avant ; si vous cherchez toujours votre pièce, il suffit de la
              déclarer à nouveau.
            </p>
            <p>
              Les traces des paiements (montants, dates, références) sont conservées <strong>dix ans</strong>, comme
              l'exige la réglementation comptable (OHADA).
            </p>
          </>
        ),
      },
      {
        id: 'priv-4',
        title: 'Vos droits et la suppression de votre compte',
        icon: UserCog,
        body: (
          <>
            <p>
              Vous pouvez demander l'accès à vos données, leur rectification ou leur suppression, et vous opposer à leur
              traitement : <ACompleter>adresse de contact pour les demandes relatives aux données</ACompleter>.
            </p>
            <p>
              Vous pouvez aussi <strong>supprimer votre compte vous-même</strong>, depuis votre espace (rubrique « Mon
              compte »). La suppression est refusée tant qu'un dossier est en cours, qu'un retrait est en attente ou que
              votre solde n'est pas nul : terminez-les d'abord. Les informations que la loi impose de garder (par exemple
              les traces des paiements) sont conservées pour la durée prévue, puis supprimées.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: 'antifraud',
    label: 'Politique anti-fraude',
    shortLabel: 'Anti-fraude',
    icon: ShieldAlert,
    title: 'Politique anti-fraude',
    summary: "Tolérance zéro contre la fraude et l'extorsion. Dispositions du Code pénal (art. 385 et suivants) relatives au recel et à l'escroquerie.",
    articles: [
      {
        id: 'fraud-1',
        title: 'Interdiction des rançons et des contacts directs',
        icon: UserX,
        body: (
          <p>
            Toute tentative d'un inventeur d'exiger une rançon ou de fixer un rendez-vous isolé en dehors d'un commissariat constitue une violation des CGU, entraînant la radiation immédiate et le signalement aux autorités de police.
          </p>
        ),
      },
      {
        id: 'fraud-2',
        title: 'Réclamations frauduleuses et faux propriétaires',
        icon: Fingerprint,
        body: (
          <p>
            La présentation d'un faux code de retrait ou la tentative de récupérer un document qui ne vous appartient pas constitue une tentative d'escroquerie constatée en flagrant délit au commissariat.
          </p>
        ),
      },
      {
        id: 'fraud-3',
        title: 'Traçabilité judiciaire complète',
        icon: Scale,
        body: (
          <p>
            Chaque action sur la plateforme (dépôt, validation OTP, tentative de scan) est horodatée et journalisée. Ces journaux peuvent être communiqués aux enquêteurs sur réquisition officielle.
          </p>
        ),
      },
    ],
  },
];

const LEGAL_HASHES: Record<LegalTab, string> = { cgu: '#cgu', privacy: '#donnees', antifraud: '#anti-fraude' };

/** Onglet légal ciblé par l'ancre de l'URL (ex. /#cgu), s'il y en a un. */
export const legalTabFromHash = (hash: string): LegalTab | null =>
  (Object.keys(LEGAL_HASHES) as LegalTab[]).find(tab => LEGAL_HASHES[tab] === hash) ?? null;

export const setLegalHash = (tab: LegalTab | null) => {
  const url = tab ? LEGAL_HASHES[tab] : window.location.pathname + window.location.search;
  window.history.replaceState(null, '', url);
};
