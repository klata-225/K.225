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
              KLATA opère en qualité de <strong>tiers de confiance technologique et financier</strong>, spécialisé dans la mise en relation sécurisée, la vérification d'authenticité et la restitution assistée par les forces de l'ordre des documents d'identification officiels (cartes nationales d'identité, passeports, permis de conduire, cartes grises, diplômes d'État, etc.) égarés sur le territoire de la République de Côte d'Ivoire et de l'espace UEMOA.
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
        title: "Obligations de l'inventeur et dépôt sous 48 h",
        icon: Clock,
        body: (
          <>
            <p>Tout utilisateur découvrant un document officiel appartenant à un tiers s'engage à :</p>
            <ul>
              <li>
                <strong>déposer physiquement le document dans un délai maximal de 48 heures</strong> dans l'un des commissariats de police partenaires ou postes de gendarmerie agréés référencés sur l'application ;
              </li>
              <li>
                <strong>ne réclamer aucune somme d'argent directe</strong>, compensation illicite ou transaction informelle en dehors du système de gratification sous séquestre prévu par KLATA ;
              </li>
              <li>
                faire enregistrer la pièce par l'agent de service et conserver le <strong>code de dépôt officiel</strong> remis par le commissariat ;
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
              Afin d'éliminer toute tentative d'extorsion et de garantir la solvabilité des transactions, KLATA applique un mécanisme strict de <strong>consignation sous séquestre électronique</strong> (Mobile Money et cartes bancaires).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/50">
                <p className="font-display text-3xl font-semibold text-emerald-800">4&nbsp;000&nbsp;F</p>
                <p className="mt-1 font-semibold text-slate-900">Gratification de l'inventeur</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Versée sur le compte Mobile Money de l'inventeur dès validation par QR code de décharge.
                </p>
              </div>
              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50">
                <p className="font-display text-3xl font-semibold text-slate-800">550&nbsp;F</p>
                <p className="mt-1 font-semibold text-slate-900">Soutien au commissariat</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Versé au fonds social du commissariat qui garde et remet la pièce.
                </p>
              </div>
              <div className="p-5 rounded-2xl border border-indigo-100 bg-indigo-50/50">
                <p className="font-display text-3xl font-semibold text-indigo-600">450&nbsp;F</p>
                <p className="mt-1 font-semibold text-slate-900">Frais de service KLATA</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Couvrent l'infrastructure, la vérification d'identité, la sécurisation bancaire et l'assistance.
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Montants indiqués pour une carte nationale d'identité (5&nbsp;000&nbsp;F). Chaque type de document a son
              propre barème, publié sur la page Tarifs.
            </p>
            <p>
              <strong>Garantie de remboursement :</strong> si la pièce déclarée s'avère non conforme ou n'est pas déposée dans les délais, l'intégralité des fonds consignés est immédiatement recréditée au propriétaire, sans pénalité.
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
              <li>Le propriétaire se présente au guichet muni de son <strong>code de retrait sécurisé</strong> reçu sur l'application.</li>
              <li>L'officier consulte le terminal sécurisé du commissariat et compare le document physique avec les informations enregistrées.</li>
              <li>L'officier remet la pièce en main propre au propriétaire légitime après vérification visuelle.</li>
              <li>L'officier valide la transaction sur son écran et génère le <strong>QR code officiel de décharge</strong>.</li>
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
              Le scan ou la saisie du jeton du <strong>QR code de décharge</strong> émis par le terminal de l'officier constitue la <strong>preuve irrévocable de la remise matérielle</strong>.
            </p>
            <p>Ce scan déclenche automatiquement le virement de la récompense vers l'inventeur et clôture définitivement le dossier sur la plateforme.</p>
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
    ],
  },
  {
    id: 'privacy',
    label: 'Protection des données',
    shortLabel: 'Données',
    icon: ShieldCheck,
    title: 'Protection des données personnelles',
    summary: "Conforme à la loi n° 2013-450 relative à la protection des données à caractère personnel en Côte d'Ivoire (ARTCI / APDP-CI).",
    articles: [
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
        title: "Droit d'accès et purge après clôture",
        icon: Trash2,
        body: (
          <p>
            Dès qu'une restitution est certifiée et clôturée, les informations d'identification détaillées sont archivées dans un coffre-fort chiffré pendant la durée légale requise, puis définitivement supprimées.
          </p>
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
            Chaque action sur la plateforme (dépôt, validation OTP, tentative de scan) est horodatée et archivée sur des registres infalsifiables, mis à la disposition des enquêteurs en cas de réquisition officielle.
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
