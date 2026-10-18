import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/** Hauteur maximale de la liste (environ 5 options) */
const HAUTEUR_MAX = 256;
/** Place minimale sous le champ ; en deçà, la liste s'ouvre vers le haut si la place y est plus grande */
const HAUTEUR_CONFORT = 176;
/** Barre de navigation collante en haut de page (h-16) et un peu d'air */
const RESERVE_HAUT = 72;

export interface OptionCombobox {
  id: string;
  libelle: string;
  /** Seconde ligne, plus discrète (région, type de lieu…) */
  detail?: string;
}

interface ComboboxProps {
  id: string;
  /** Texte du champ */
  value: string;
  /** Saisie de l'utilisateur */
  onChange: (texte: string) => void;
  options: OptionCombobox[];
  onSelect: (option: OptionCombobox) => void;
  onBlur?: () => void;
  /** Option correspondant à la valeur choisie (coche) */
  choisi?: string;
  /** Liste de choix (pays) : chevron, ouverture au clic, option choisie mise en avant à l'ouverture */
  selection?: boolean;
  /** La première proposition devient active (Entrée la choisit) : filtre d'une liste fermée */
  activerPremier?: boolean;
  /** Affiché sous le champ quand la saisie ne correspond à rien (hors de la liste, pour rester valide en ARIA) */
  messageAucun?: string;
  /** Annonce aux lecteurs d'écran du nombre de propositions */
  annonce: (nombre: number) => string;
  hasError?: boolean;
  describedBy?: string;
  placeholder?: string;
  autoComplete?: string;
  className: string;
}

/**
 * Champ texte avec liste de propositions (motif ARIA « combobox » avec listbox) :
 * flèches haut/bas pour parcourir, Entrée pour choisir, Échap pour fermer.
 * La saisie libre n'est jamais remplacée tant qu'aucune proposition n'est choisie,
 * et Entrée sans proposition active envoie le formulaire comme un champ ordinaire.
 */
export default function Combobox({
  id,
  value,
  onChange,
  options,
  onSelect,
  onBlur,
  choisi,
  selection = false,
  activerPremier = false,
  messageAucun,
  annonce,
  hasError,
  describedBy,
  placeholder,
  autoComplete = 'off',
  className,
}: ComboboxProps) {
  const listId = `${id}-liste`;
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listeRef = useRef<HTMLUListElement>(null);

  const deplie = ouvert && options.length > 0;
  const aucun = ouvert && options.length === 0 && Boolean(messageAucun);

  // Nouvelles propositions : aucune n'est active (la saisie reste celle de l'utilisateur),
  // sauf pour filtrer une liste fermée où la première correspondance est proposée
  const cleOptions = options.map(o => o.id).join('|');
  useEffect(() => {
    setActif(activerPremier && cleOptions ? 0 : -1);
  }, [cleOptions, activerPremier]);

  // Garde l'option active visible dans la liste (sans faire défiler la page)
  useEffect(() => {
    const liste = listeRef.current;
    if (!deplie || actif < 0 || !liste) return;
    const option = liste.querySelector<HTMLElement>(`#${CSS.escape(`${id}-option-${actif}`)}`);
    if (!option) return;
    if (option.offsetTop < liste.scrollTop) liste.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > liste.scrollTop + liste.clientHeight)
      liste.scrollTop = option.offsetTop + option.offsetHeight - liste.clientHeight;
  }, [actif, deplie, id]);

  /**
   * Place la liste dans la partie visible de l'écran : sous le champ, au-dessus de la
   * barre d'actions collante du formulaire ([data-actions-collantes]) et du clavier
   * virtuel ; vers le haut quand la place y est plus grande.
   */
  const [placement, setPlacement] = useState<{ versLeHaut: boolean; hauteur: number }>({ versLeHaut: false, hauteur: HAUTEUR_MAX });
  useLayoutEffect(() => {
    if (!deplie && !aucun) return;
    const calculer = () => {
      const champ = inputRef.current;
      if (!champ) return;
      const r = champ.getBoundingClientRect();
      const ecran = window.visualViewport?.height ?? window.innerHeight;
      const barre = champ.closest('form')?.querySelector('[data-actions-collantes]')?.getBoundingClientRect();
      const limiteBas = barre && barre.top < ecran ? barre.top : ecran;
      const dessous = limiteBas - r.bottom - 8;
      const dessus = r.top - RESERVE_HAUT - 8;
      // Hauteur réelle de la liste (ou du message « aucun »), plafonnée
      const voulu = Math.min(HAUTEUR_MAX, (deplie ? listeRef.current?.scrollHeight : 56) || HAUTEUR_MAX);
      const versLeHaut = dessous < Math.min(voulu, HAUTEUR_CONFORT) && dessus > dessous;
      const place = versLeHaut ? dessus : dessous;
      setPlacement({ versLeHaut, hauteur: Math.max(96, Math.min(HAUTEUR_MAX, place)) });
    };
    calculer();
    window.addEventListener('scroll', calculer, { passive: true });
    window.addEventListener('resize', calculer);
    window.visualViewport?.addEventListener('resize', calculer);
    return () => {
      window.removeEventListener('scroll', calculer);
      window.removeEventListener('resize', calculer);
      window.visualViewport?.removeEventListener('resize', calculer);
    };
  }, [deplie, aucun, options.length]);
  const positionListe = placement.versLeHaut ? 'bottom-full mb-1' : 'top-full mt-1';

  const ouvrir = (versActif?: 'premier' | 'dernier') => {
    setOuvert(true);
    if (options.length === 0) return;
    const indexChoisi = selection && choisi ? options.findIndex(o => o.id === choisi) : -1;
    if (indexChoisi >= 0) setActif(indexChoisi);
    else if (versActif === 'premier') setActif(0);
    else if (versActif === 'dernier') setActif(options.length - 1);
  };

  const choisir = (option: OptionCombobox) => {
    onSelect(option);
    setOuvert(false);
    setActif(-1);
  };

  const surTouche = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!deplie || e.altKey) ouvrir('premier');
        else setActif(i => (i + 1) % options.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!deplie) ouvrir('dernier');
        else setActif(i => (i <= 0 ? options.length - 1 : i - 1));
        break;
      case 'Enter':
        if (deplie && actif >= 0) {
          e.preventDefault();
          choisir(options[actif]);
        } else {
          setOuvert(false);
        }
        break;
      case 'Escape':
        if (ouvert) {
          // Ferme la liste sans fermer une éventuelle fenêtre parente
          e.preventDefault();
          e.stopPropagation();
          setOuvert(false);
          setActif(-1);
        }
        break;
      case 'Tab':
        setOuvert(false);
        break;
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={deplie}
        aria-controls={listId}
        aria-activedescendant={deplie && actif >= 0 ? `${id}-option-${actif}` : undefined}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        autoComplete={autoComplete}
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onChange={e => {
          onChange(e.target.value);
          setOuvert(true);
        }}
        onKeyDown={surTouche}
        onClick={() => {
          if (selection) {
            if (ouvert) setOuvert(false);
            else ouvrir();
          }
        }}
        onBlur={() => {
          setOuvert(false);
          setActif(-1);
          onBlur?.();
        }}
        className={`${className} ${selection ? 'pr-11 cursor-pointer' : ''}`}
      />
      {selection && (
        <ChevronDown
          className={`pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 transition-transform motion-reduce:transition-none ${deplie ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      )}

      {/* Sous la barre d'actions collante du formulaire (z-10) : elle reste cliquable */}
      <ul
        ref={listeRef}
        id={listId}
        role="listbox"
        aria-label="Propositions"
        hidden={!deplie}
        // Garde le focus dans le champ : un clic (option, barre de défilement) ne ferme pas la liste
        onMouseDown={e => e.preventDefault()}
        style={{ maxHeight: placement.hauteur }}
        className={`absolute left-0 right-0 ${positionListe} z-[5] overflow-y-auto overscroll-contain py-1 bg-white border border-slate-200 rounded-xl shadow-lg`}
      >
        {options.map((option, index) => {
          const estActif = index === actif;
          const estChoisi = option.id === choisi;
          return (
            <li
              key={option.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={estActif}
              onClick={() => choisir(option)}
              className={`flex items-center gap-3 min-h-11 px-4 py-2 cursor-pointer text-base ${
                estActif ? 'bg-indigo-50 text-slate-900' : 'text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${estChoisi ? 'font-semibold' : ''}`}>{option.libelle}</span>
                {option.detail && <span className="block truncate text-sm text-slate-500">{option.detail}</span>}
              </span>
              {estChoisi && <Check className="w-4 h-4 shrink-0 text-indigo-600" aria-hidden="true" />}
            </li>
          );
        })}
      </ul>

      {aucun && (
        <p className={`absolute left-0 right-0 ${positionListe} z-[5] px-4 py-3 bg-white border border-slate-200 rounded-xl shadow-lg text-sm text-slate-600`}>
          {messageAucun}
        </p>
      )}

      <span className="sr-only" role="status" aria-live="polite">
        {deplie ? annonce(options.length) : aucun ? messageAucun : ''}
      </span>
    </div>
  );
}
