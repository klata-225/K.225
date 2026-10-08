import React from 'react';
import {
  GraduationCap,
  Building2,
  Landmark,
  Lock,
  HeartHandshake,
  Scale,
  ArrowRight,
  BrainCircuit,
  Waypoints,
  Quote,
  HelpCircle,
  IdCard,
} from 'lucide-react';
import SectionHeader from '../components/ui/SectionHeader';
import Reveal from '../components/ui/Reveal';
import Button from '../components/ui/Button';
import { LogoWatermark } from '../components/ui/Logo';
import { DOCUMENT_CONFIGS, MULTI_DOC_PACK } from '../data';

interface AboutPageProps {
  onSearch: () => void;
  onDeclareFound: () => void;
}

const DOTS = [
  "Des pièces d'identité qui traînent sur le trottoir, que personne ne ramasse.",
  'Ma propre CMU perdue, et les démarches qui recommencent à zéro.',
  'Des photos de cartes publiées en statut WhatsApp : le numéro complet, la date de naissance, tout exposé.',
  'Des annonces dispersées dans des groupes, sans suite, sans preuve, sans confiance.',
];

const OBSTACLES = [
  {
    icon: HelpCircle,
    title: 'Nulle part où la déposer',
    text: "La personne veut rendre la pièce. Elle ne sait ni où la déposer, ni comment joindre le propriétaire sans se mettre en danger. Faute de chemin clair, la pièce reste dans un tiroir.",
  },
  {
    icon: Waypoints,
    title: 'Aucune raison de se déplacer',
    text: "Aller au commissariat coûte du temps et du transport. Sans reconnaissance au bout, le réflexe ne s'installe jamais, même chez quelqu'un de bonne volonté.",
  },
  {
    icon: IdCard,
    title: 'La valeur du document est ignorée',
    text: "Une carte ramassée dans la rue, c'est un concours passé, un emploi signé, un voyage sauvé. Rendre un papier peut changer une vie : encore faut-il le savoir.",
  },
];

const PRINCIPLES = [
  {
    icon: Landmark,
    title: 'La remise se fait au commissariat',
    text: "Le propriétaire et la personne qui a trouvé la pièce ne se rencontrent jamais. Un officier remet le document, vérifie l'identité et valide l'échange.",
  },
  {
    icon: Lock,
    title: "L'argent ne bouge qu'à la remise",
    text: "La récompense est consignée chez KLATA dès la correspondance. Elle n'est versée qu'après validation par l'officier, et rendue si la remise n'a pas lieu.",
  },
  {
    icon: HeartHandshake,
    title: 'Installer le réflexe',
    text: "La récompense n'achète pas un service : elle reconnaît un geste civique et donne une raison concrète de faire le détour par le commissariat.",
  },
];

const FOUNDERS = [
  { initials: 'DA', name: 'DJABIA Kassi Vincent André', role: 'Ingénieur logiciel' },
  { initials: 'OA', name: 'OMEPIEU Christ Axell', role: 'Ingénieur logiciel' },
];

export default function AboutPage({ onSearch, onDeclareFound }: AboutPageProps) {
  const cni = DOCUMENT_CONFIGS.find(d => d.id === 'cni');
  const permis = DOCUMENT_CONFIGS.find(d => d.id === 'license');
  const passeport = DOCUMENT_CONFIGS.find(d => d.id === 'passport');
  const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

  return (
    <div id="view-about">
      {/* En-tête */}
      <section className="relative overflow-hidden bg-indigo-600 text-white">
        <div className="absolute -top-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-indigo-500/40 blur-3xl" aria-hidden="true" />
        <LogoWatermark className="hidden lg:block top-16 right-10 xl:right-20" size="w-64 h-64" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="max-w-3xl space-y-5">
            <p className="text-sm font-semibold text-accent-300">À propos de nous</p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08]">
              Des points isolés, que nous avons reliés
            </h1>
            <p className="text-lg text-indigo-100/80 leading-relaxed">
              KLATA ne vient pas d'une idée de bureau. Il vient de scènes vues chaque semaine en Côte d'Ivoire, qui
              n'avaient aucun rapport entre elles — jusqu'au jour où nous les avons mises bout à bout.
            </p>
          </div>
        </div>
      </section>

      {/* Les points */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-accent-50 text-accent-800 rounded-full text-sm font-medium">
              <Building2 className="w-4 h-4" aria-hidden="true" />
              Un produit AfriDigital · Côte d'Ivoire
            </span>
          </Reveal>

          <Reveal delay={0.05}>
            <h2 className="mt-6 font-display text-3xl font-semibold text-slate-900 tracking-tight">
              Ce que nous voyions, séparément
            </h2>
          </Reveal>

          <ol className="mt-8 space-y-4">
            {DOTS.map((dot, i) => (
              <li key={dot}>
                <Reveal delay={0.06 + i * 0.06} className="flex gap-4 p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-2xl">
                  <span className="w-8 h-8 shrink-0 rounded-full bg-white border border-slate-200 text-indigo-600 font-mono text-sm font-semibold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <p className="text-slate-700 leading-relaxed">{dot}</p>
                </Reveal>
              </li>
            ))}
          </ol>

          <Reveal delay={0.3}>
            <div className="mt-8 space-y-5 text-lg text-slate-700 leading-relaxed">
              <p>
                Quatre situations banales, quatre points sans lien apparent. En en parlant entre nous, le dessin est
                apparu d'un coup : c'est le même problème, pris par quatre bouts différents. Il manquait simplement un
                chemin entre celui qui trouve et celui qui a perdu.
              </p>
              <p>
                De cette conversation est née la pièce qui manquait : faire passer ce chemin par le commissariat. Un
                lieu qui existe déjà partout, qui inspire confiance, et qui sait vérifier une identité. Nous avons
                construit tout le reste autour de ce flux.
              </p>
            </div>
          </Reveal>

          <Reveal delay={0.36}>
            <figure className="mt-10 p-6 sm:p-8 bg-indigo-600 text-white rounded-3xl">
              <Quote className="w-7 h-7 text-accent-300" aria-hidden="true" />
              <blockquote className="mt-4 font-display text-xl sm:text-2xl leading-snug">
                Cette idée m'est venue par ma foi au Saint-Esprit. Le reste n'a été que du travail.
              </blockquote>
              <figcaption className="mt-4 text-sm text-indigo-100/80">Vincent André, cofondateur</figcaption>
            </figure>
          </Reveal>
        </div>
      </section>

      {/* Les fondateurs */}
      <section className="py-20 sm:py-24 bg-slate-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              align="left"
              eyebrow="Qui nous sommes"
              title="Deux ingénieurs logiciel"
              description="Nous nous sommes formés à l'Institut International de Technologie (IIT) de Grand-Bassam, et nous développons KLATA au sein d'AfriDigital."
            />
          </Reveal>

          <ul className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FOUNDERS.map(({ initials, name, role }, i) => (
              <li key={name}>
                <Reveal delay={i * 0.08} className="h-full p-6 bg-white border border-slate-200 rounded-3xl">
                  <span className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-display text-xl font-semibold flex items-center justify-center">
                    {initials}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-slate-900 leading-snug">{name}</h3>
                  <p className="mt-1 text-sm text-slate-600">{role} · AfriDigital</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Diplômé de l'IIT Grand-Bassam
                  </p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Le vrai blocage */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Le vrai blocage"
              title="Le problème : comment je rends ce document ?"
              description="La plupart des gens veulent rendre la pièce. Trois choses les arrêtent."
            />
          </Reveal>

          <ul className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-5">
            {OBSTACLES.map(({ icon: Icon, title, text }, i) => (
              <li key={title}>
                <Reveal delay={i * 0.08} className="h-full p-6 sm:p-7 bg-slate-50 border border-slate-200 rounded-3xl">
                  <span className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-accent-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-slate-900">{title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{text}</p>
                </Reveal>
              </li>
            ))}
          </ul>

          <Reveal delay={0.3}>
            <p className="mt-10 max-w-3xl mx-auto text-center text-lg font-semibold text-slate-900">
              KLATA existe pour donner une réponse simple à cette question.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Ce qui nous guide */}
      <section className="py-20 sm:py-24 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Nos règles"
              title="Trois principes, jamais négociés"
              description="Ils déterminent chaque écran de l'application."
            />
          </Reveal>

          <ul className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-5">
            {PRINCIPLES.map(({ icon: Icon, title, text }, i) => (
              <li key={title}>
                <Reveal delay={i * 0.08} className="h-full p-6 sm:p-7 bg-white border border-slate-200 rounded-3xl">
                  <span className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-slate-900">{title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Machine learning */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="p-6 sm:p-8 bg-indigo-600 text-white rounded-3xl">
              <span className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center">
                <BrainCircuit className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight">
                La machine fait le rapprochement
              </h2>
              <p className="mt-3 text-indigo-100/85 leading-relaxed">
                Un nom mal orthographié, un prénom inversé, une photo floue : c'est ce qui fait qu'une pièce reste
                introuvable alors qu'elle est déjà déclarée. Nous entraînons KLATA à relier ces déclarations toutes
                seules.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-indigo-50">
                <li className="flex gap-3">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent-400 shrink-0" aria-hidden="true" />
                  Lecture automatique du nom et du numéro sur la photo de la pièce déposée.
                </li>
                <li className="flex gap-3">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent-400 shrink-0" aria-hidden="true" />
                  Rapprochement entre pertes et trouvailles malgré les fautes d'orthographe.
                </li>
                <li className="flex gap-3">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent-400 shrink-0" aria-hidden="true" />
                  Détection des fausses réclamations et des tentatives de chantage.
                </li>
              </ul>
              <p className="mt-6 text-sm text-indigo-100/70 leading-relaxed">
                La décision finale appartient toujours à l'officier au guichet. La machine fait gagner du temps, elle
                ne valide rien à sa place.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Le modèle, en clair */}
      <section className="py-20 sm:py-24 bg-slate-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader align="left" eyebrow="Notre modèle" title="Comment KLATA se finance" />
          </Reveal>

          <Reveal delay={0.05}>
            <dl className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
              <div className="flex justify-between gap-6 py-4">
                <dt className="text-slate-700">Déclarer une perte</dt>
                <dd className="font-semibold text-slate-900 shrink-0">Gratuit</dd>
              </div>
              <div className="flex justify-between gap-6 py-4">
                <dt className="text-slate-700">Publier une pièce trouvée</dt>
                <dd className="font-semibold text-slate-900 shrink-0">100 FCFA</dd>
              </div>
              <div className="flex justify-between gap-6 py-4">
                <dt className="text-slate-700">
                  Carte nationale d'identité
                  <span className="block text-sm text-slate-500">{fcfa(cni?.inventorShare ?? 4000)} à la personne qui l'a rendue</span>
                </dt>
                <dd className="font-semibold text-slate-900 shrink-0">{fcfa(cni?.rewardAmount ?? 5000)}</dd>
              </div>
              <div className="flex justify-between gap-6 py-4">
                <dt className="text-slate-700">
                  Permis de conduire
                  <span className="block text-sm text-slate-500">{fcfa(permis?.inventorShare ?? 5500)} à la personne qui l'a rendu</span>
                </dt>
                <dd className="font-semibold text-slate-900 shrink-0">{fcfa(permis?.rewardAmount ?? 7000)}</dd>
              </div>
              <div className="flex justify-between gap-6 py-4">
                <dt className="text-slate-700">
                  Passeport ou carte bancaire
                  <span className="block text-sm text-slate-500">{fcfa(passeport?.inventorShare ?? 8000)} à la personne qui l'a rendu</span>
                </dt>
                <dd className="font-semibold text-slate-900 shrink-0">{fcfa(passeport?.rewardAmount ?? 10000)}</dd>
              </div>
              <div className="flex justify-between gap-6 py-4">
                <dt className="text-slate-700">
                  Pack multi-documents
                  <span className="block text-sm text-slate-500">
                    {MULTI_DOC_PACK.minDocs} pièces et plus · {fcfa(MULTI_DOC_PACK.inventorShare)} à la personne qui les a rendues
                  </span>
                </dt>
                <dd className="font-semibold text-slate-900 shrink-0">{fcfa(MULTI_DOC_PACK.rewardAmount)}</dd>
              </div>
            </dl>
          </Reveal>

          <Reveal delay={0.1}>
            <p className="mt-6 text-sm text-slate-600 leading-relaxed">
              Sur chaque récompense, une part soutient le fonds social du commissariat qui garde et remet la pièce,
              et une part couvre les frais de KLATA : la vérification des numéros par SMS, la sécurisation des fonds
              consignés et le lien avec les postes partenaires. Rien d'autre n'est facturé : pas d'abonnement, pas de
              publicité, pas de revente de données.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Cadre légal */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="p-6 sm:p-8 bg-slate-50 border border-slate-200 rounded-3xl">
              <span className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-accent-700 flex items-center justify-center">
                <Scale className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="mt-5 font-display text-2xl font-semibold text-slate-900 tracking-tight">Un cadre, pas une promesse</h2>
              <p className="mt-3 text-slate-700 leading-relaxed">
                KLATA opère en Côte d'Ivoire, sous le droit ivoirien et les actes uniformes de l'OHADA. Les données
                personnelles suivent la loi n° 2013-450 (APDP-CI) : les numéros complets des pièces ne sont jamais
                affichés publiquement, et les dossiers clôturés sont purgés après la durée légale.
              </p>
              <p className="mt-3 text-slate-700 leading-relaxed">
                Réclamer une rançon ou fixer un rendez-vous hors d'un commissariat vaut radiation immédiate et
                signalement aux autorités.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Appel à l'action */}
      <section className="py-16 sm:py-20 bg-slate-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="p-6 py-12 sm:px-12 bg-accent-50 border border-accent-100 rounded-3xl text-center">
              <h2 className="font-display text-3xl font-semibold text-slate-900 tracking-tight">
                Un document traîne quelque part
              </h2>
              <p className="mt-3 text-slate-600">Le vôtre, ou celui de quelqu'un d'autre.</p>
              <div className="mt-8 flex flex-col xs:flex-row items-center justify-center gap-3">
                <Button size="lg" onClick={onSearch} className="w-full xs:w-auto">
                  Rechercher ma pièce
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </Button>
                <Button size="lg" variant="secondary" onClick={onDeclareFound} className="w-full xs:w-auto">
                  J'ai trouvé un document
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
