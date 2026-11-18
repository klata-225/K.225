/** Forme grise de l'espace pendant son chargement : la page paraît plus rapide qu'avec une roue qui tourne. */
function Bloc({ className = '' }: { className?: string }) {
  return <span className={`block rounded-full bg-slate-200/80 ${className}`} />;
}

export default function SqueletteEspace() {
  return (
    <div className="bg-[#F6F7FB] min-h-[calc(100vh-4rem)] py-5 sm:py-8" role="status" aria-label="Chargement de votre espace">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6 animate-pulse">
        {/* Carte du solde */}
        <div className="rounded-[28px] bg-slate-300/70 px-5 sm:px-7 pt-6 pb-7">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-white/40" />
            <div className="space-y-2">
              <span className="block h-2.5 w-16 rounded-full bg-white/40" />
              <span className="block h-3.5 w-36 rounded-full bg-white/50" />
            </div>
          </div>
          <span className="mt-8 block h-2.5 w-28 rounded-full bg-white/40" />
          <span className="mt-3 block h-10 w-40 rounded-2xl bg-white/50" />
        </div>

        {/* Section et ses cartes */}
        <Bloc className="h-4 w-28" />
        {[0, 1].map(i => (
          <div key={i} className="carte flex items-center gap-4 p-4 sm:p-5">
            <span className="w-14 h-14 rounded-2xl bg-slate-200/80 shrink-0" />
            <div className="flex-1 space-y-2.5">
              <Bloc className="h-3 w-1/3" />
              <Bloc className="h-4 w-2/3" />
              <Bloc className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
