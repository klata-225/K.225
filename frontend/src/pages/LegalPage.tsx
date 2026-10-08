import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Landmark, Lock, EyeOff, CalendarDays } from 'lucide-react';
import { LEGAL_DOCUMENTS, LegalTab, CGU_ACCEPTED_EVENT } from '../content/legal';
import Button from '../components/ui/Button';
import Reveal from '../components/ui/Reveal';
import { LogoWatermark } from '../components/ui/Logo';


interface LegalPageProps {
  tab: LegalTab;
  onTabChange: (tab: LegalTab) => void;
  onBack: () => void;
}

const ESSENTIALS = [
  { icon: Landmark, title: 'Remise au commissariat uniquement', text: 'Aucun rendez-vous entre particuliers. La pièce transite par un officier.' },
  { icon: Lock, title: 'Récompense sous séquestre', text: "La récompense va à l'inventeur, avec une part pour le commissariat et des frais KLATA, versés seulement après la remise." },
  { icon: EyeOff, title: 'Données masquées', text: "Les numéros de vos pièces ne sont jamais affichés en entier." },
];

const hasAccepted = () => {
  try {
    return localStorage.getItem('klata_cgu_accepted') === 'true';
  } catch {
    return false;
  }
};

export default function LegalPage({ tab, onTabChange, onBack }: LegalPageProps) {
  const doc = LEGAL_DOCUMENTS.find(d => d.id === tab) ?? LEGAL_DOCUMENTS[0];
  const [activeArticle, setActiveArticle] = useState(doc.articles[0].id);
  const [accepted, setAccepted] = useState(hasAccepted);

  // Sommaire : suit l'article en cours de lecture
  useEffect(() => {
    setActiveArticle(doc.articles[0].id);
    const sections = doc.articles.map(a => document.getElementById(a.id)).filter((el): el is HTMLElement => !!el);
    const observer = new IntersectionObserver(
      entries => {
        const visible = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveArticle(visible[0].target.id);
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );
    sections.forEach(section => observer.observe(section));
    return () => observer.disconnect();
  }, [doc]);

  const goToArticle = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveArticle(id);
  };

  const changeTab = (next: LegalTab) => {
    onTabChange(next);
    const top = document.getElementById('legal-content')?.getBoundingClientRect().top ?? 0;
    if (top < 0) {
      document.getElementById('legal-content')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const accept = () => {
    try {
      localStorage.setItem('klata_cgu_accepted', 'true');
      localStorage.setItem('klata_cgu_accepted_date', new Date().toISOString());
    } catch {
      // stockage indisponible : l'acceptation vaut pour la session
    }
    window.dispatchEvent(new Event(CGU_ACCEPTED_EVENT));
    setAccepted(true);
  };

  return (
    <div id="view-legal">
      {/* En-tête */}
      <section className="relative overflow-hidden bg-indigo-600 text-white">
        <div className="absolute -top-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-indigo-500/40 blur-3xl" aria-hidden="true" />
          <LogoWatermark className="hidden lg:block top-16 right-8 xl:right-16" size="w-72 h-72" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 sm:pb-20">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-11 text-sm font-medium text-indigo-100 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour
          </button>

          <div className="mt-6 max-w-3xl space-y-5">
            <p className="text-sm font-semibold text-accent-300">Cadre légal</p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08]">
              Des règles claires pour une restitution sans risque
            </h1>
            <p className="text-lg text-indigo-100/80 leading-relaxed">
              Ce qui vous engage, ce qui nous engage, et comment vos données sont protégées.
            </p>
            <p className="inline-flex items-center gap-2 text-sm text-indigo-100/70">
              <CalendarDays className="w-4 h-4" aria-hidden="true" />
              Version 2.4 · 2026 · Droit ivoirien et OHADA
            </p>
          </div>

          <ul className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
            {ESSENTIALS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4 p-5 rounded-2xl bg-white/[0.07] border border-white/10">
                <span className="w-10 h-10 rounded-xl bg-accent-700 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="mt-1 text-sm text-indigo-100/75 leading-relaxed">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Onglets fixes */}
      <div className="sticky top-16 z-30 bg-white/95 backdrop-blur border-b border-slate-200" id="legal-content">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-1 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Documents légaux">
            {LEGAL_DOCUMENTS.map(({ id, label, shortLabel, icon: Icon }) => {
              const isActive = id === doc.id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => changeTab(id)}
                  className={`relative inline-flex items-center gap-2 min-h-14 px-3 sm:px-4 text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    isActive ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-900'
                  }`}
                  id={`tab-${id}-btn`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                  {isActive && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-indigo-600" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contenu */}
      <div className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
          <aside className="hidden lg:block lg:col-span-3">
            <nav className="sticky top-40 space-y-1" aria-label="Sommaire">
              <p className="px-3 pb-2 text-xs font-semibold text-slate-500">Sommaire</p>
              {doc.articles.map((article, i) => {
                const isActive = article.id === activeArticle;
                return (
                  <button
                    key={article.id}
                    onClick={() => goToArticle(article.id)}
                    aria-current={isActive ? 'location' : undefined}
                    className={`w-full flex gap-3 px-3 py-2 rounded-xl text-left text-sm cursor-pointer transition-colors ${
                      isActive ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="font-mono text-xs pt-0.5 opacity-70">{String(i + 1).padStart(2, '0')}</span>
                    <span>{article.title}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <article className="lg:col-span-9 max-w-3xl" key={doc.id}>
            <header className="pb-8 border-b border-slate-200 animate-fade-in">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">{doc.title}</h2>
              <p className="mt-3 text-lg text-slate-600 leading-relaxed">{doc.summary}</p>
            </header>

            {/* Sommaire mobile */}
            <nav className="lg:hidden mt-6 flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4" aria-label="Sommaire">
              {doc.articles.map((article, i) => (
                <button
                  key={article.id}
                  onClick={() => goToArticle(article.id)}
                  className="shrink-0 min-h-10 px-3.5 rounded-full bg-slate-100 text-sm text-slate-700 cursor-pointer"
                >
                  {i + 1}. {article.title}
                </button>
              ))}
            </nav>

            <div className="divide-y divide-slate-100">
              {doc.articles.map((article, i) => {
                const Icon = article.icon;
                return (
                  <section key={article.id} id={article.id} className="py-10 scroll-mt-36 animate-fade-in">
                    <div className="flex items-start gap-4">
                      <span className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div className="pt-0.5">
                        <p className="text-xs font-semibold text-slate-500">Article {i + 1}</p>
                        <h3 className="text-xl font-semibold text-slate-900 leading-snug">{article.title}</h3>
                      </div>
                    </div>
                    <div className="mt-5 space-y-4 text-base text-slate-700 leading-relaxed [&_strong]:font-semibold [&_strong]:text-slate-900 [&>ul]:list-disc [&>ul]:pl-6 [&>ul]:space-y-2 [&>ol]:list-decimal [&>ol]:pl-6 [&>ol]:space-y-2 [&_li]:pl-1 [&_code]:font-mono [&_code]:text-sm [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded">
                      {article.body}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Acceptation */}
            <Reveal className="mt-6 p-6 sm:p-8 rounded-3xl bg-slate-50 border border-slate-200">
              {accepted ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Check className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <p className="font-semibold text-slate-900">Vous avez accepté les conditions d'utilisation.</p>
                  </div>
                  <Button variant="secondary" onClick={onBack}>
                    Revenir au site
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div>
                    <p className="font-semibold text-slate-900">En utilisant KLATA, vous acceptez ces conditions.</p>
                    <p className="mt-1 text-sm text-slate-600">CGU, protection des données et politique anti-fraude.</p>
                  </div>
                  <Button onClick={accept} className="shrink-0" id="terms-accept-btn">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    J'ai lu et j'accepte
                  </Button>
                </div>
              )}
            </Reveal>
          </article>
        </div>
      </div>
    </div>
  );
}
