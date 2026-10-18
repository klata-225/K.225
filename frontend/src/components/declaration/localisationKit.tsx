/**
 * Champs de localisation des formulaires : choix d'un pays (liste ISO fixe,
 * avec recherche) et lieu de naissance en Côte d'Ivoire (suggestions, saisie
 * libre toujours permise).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Combobox, { OptionCombobox } from '../ui/Combobox';
import { localisation } from '../../api/klata';
import { ApiLieu, ApiPays } from '../../api/types';
import { inputClass } from './formKit';

export const CODE_COTE_IVOIRE = 'CI';
/** Naissance à l'étranger : la Côte d'Ivoire n'est pas proposée */
export const SAUF_COTE_IVOIRE = [CODE_COTE_IVOIRE];

export type EtatPays = { statut: 'chargement' | 'indisponible'; pays: [] } | { statut: 'pret'; pays: ApiPays[] };

/**
 * Liste des pays, chargée une fois pour toute l'application (voir localisation.pays).
 * « indisponible » : l'appel a échoué, le formulaire se passe des champs de pays.
 */
export function usePays(): EtatPays {
  const [etat, setEtat] = useState<EtatPays>({ statut: 'chargement', pays: [] });
  useEffect(() => {
    let actif = true;
    localisation
      .pays()
      .then(pays => actif && setEtat({ statut: 'pret', pays }))
      .catch(() => actif && setEtat({ statut: 'indisponible', pays: [] }));
    return () => {
      actif = false;
    };
  }, []);
  return etat;
}

/** Minuscules, sans accents ni apostrophes typographiques : « Côte d’Ivoire » → « cote d'ivoire » */
const normaliser = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’`]/g, "'")
    .toLowerCase()
    .trim();

/** Nom d'un pays d'après son code ; Côte d'Ivoire connue même avant le chargement de la liste. */
export const nomPays = (pays: ApiPays[], code: string) =>
  pays.find(p => p.code === code)?.nom ?? (code === CODE_COTE_IVOIRE ? "Côte d'Ivoire" : code);

interface PaysSelectProps {
  id: string;
  /** Code alpha-2 choisi, '' si aucun */
  value: string;
  onChange: (code: string) => void;
  pays: ApiPays[];
  /** Codes à ne pas proposer (Côte d'Ivoire pour une naissance à l'étranger) */
  exclure?: string[];
  hasError?: boolean;
  describedBy?: string;
  placeholder?: string;
}

/**
 * Choix d'un pays parmi les 249 de la norme ISO 3166-1. On tape quelques lettres
 * (« fra », « cote », ou le code « FR », « CIV ») pour filtrer la liste.
 * En quittant le champ : une saisie qui désigne un seul pays le choisit, un champ
 * vidé retire le choix, sinon le pays précédent revient.
 */
export function PaysSelect({ id, value, onChange, pays, exclure, hasError, describedBy, placeholder = 'Choisissez un pays' }: PaysSelectProps) {
  const [texte, setTexte] = useState(() => (value ? nomPays(pays, value) : ''));
  /** null : la personne n'a rien tapé depuis l'ouverture, toute la liste est proposée */
  const [filtre, setFiltre] = useState<string | null>(null);
  const focus = useRef(false);

  const liste = useMemo(
    () => pays.filter(p => !exclure?.includes(p.code)).map(p => ({ ...p, cle: normaliser(p.nom) })),
    [pays, exclure]
  );

  const trouves = useMemo(() => {
    const q = filtre === null ? '' : normaliser(filtre);
    if (!q) return liste;
    const code = q.toUpperCase();
    const debut: typeof liste = [];
    const ailleurs: typeof liste = [];
    liste.forEach(p => {
      if (p.code === code || p.code_alpha3 === code || p.cle.startsWith(q)) debut.push(p);
      else if (p.cle.includes(q)) ailleurs.push(p);
    });
    return [...debut, ...ailleurs];
  }, [liste, filtre]);

  const options = useMemo<OptionCombobox[]>(() => trouves.map(p => ({ id: p.code, libelle: p.nom })), [trouves]);

  // Valeur changée de l'extérieur (réinitialisation, liste chargée) : le texte suit
  useEffect(() => {
    if (!focus.current) setTexte(value ? nomPays(pays, value) : '');
  }, [value, pays]);

  const quitter = () => {
    focus.current = false;
    const saisie = normaliser(texte);
    if (!saisie) {
      onChange('');
      setTexte('');
    } else {
      const exact = liste.find(p => p.cle === saisie || p.code === saisie.toUpperCase() || p.code_alpha3 === saisie.toUpperCase());
      const choix = exact ?? (filtre !== null && trouves.length === 1 ? trouves[0] : undefined);
      if (choix) {
        onChange(choix.code);
        setTexte(choix.nom);
      } else {
        setTexte(value ? nomPays(pays, value) : '');
      }
    }
    setFiltre(null);
  };

  return (
    <div onFocus={() => (focus.current = true)}>
      <Combobox
        id={id}
        value={texte}
        onChange={t => {
          setTexte(t);
          setFiltre(t);
        }}
        options={options}
        onSelect={o => {
          onChange(o.id);
          setTexte(o.libelle);
          setFiltre(null);
        }}
        onBlur={quitter}
        choisi={value}
        selection
        activerPremier={Boolean(filtre?.trim())}
        messageAucun={filtre ? `Aucun pays ne correspond à « ${filtre.trim()} ».` : undefined}
        annonce={n => (n > 1 ? `${n} pays proposés.` : '1 pays proposé.')}
        hasError={hasError}
        describedBy={describedBy}
        placeholder={placeholder}
        autoComplete="off"
        className={inputClass(hasError)}
      />
    </div>
  );
}

const TYPE_LIEU: Record<ApiLieu['type'], string> = {
  ville: 'Ville',
  commune: 'Commune',
  sous_prefecture: 'Sous-préfecture',
};

/** Délai après la dernière frappe avant de chercher des suggestions */
const ANTI_REBOND_MS = 250;

interface LieuInputProps {
  id: string;
  value: string;
  onChange: (texte: string) => void;
  /** false : pas de suggestions (naissance à l'étranger), simple champ texte */
  suggestions?: boolean;
  hasError?: boolean;
  describedBy?: string;
  placeholder?: string;
}

/**
 * Lieu en Côte d'Ivoire : suggestions de villes, communes et sous-préfectures
 * dès 2 caractères. La saisie libre reste valable : une suggestion ne remplace
 * le texte que si on la choisit. Sans réponse de l'API, c'est un champ ordinaire.
 */
export function LieuInput({ id, value, onChange, suggestions = true, hasError, describedBy, placeholder }: LieuInputProps) {
  const [options, setOptions] = useState<OptionCombobox[]>([]);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Numéro de la dernière recherche : une réponse plus ancienne est ignorée */
  const derniere = useRef(0);

  useEffect(() => () => clearTimeout(minuterie.current), []);
  useEffect(() => {
    if (!suggestions) setOptions([]);
  }, [suggestions]);

  const chercher = (texte: string) => {
    clearTimeout(minuterie.current);
    const numero = ++derniere.current;
    const q = texte.trim();
    if (!suggestions || q.length < 2) {
      setOptions([]);
      return;
    }
    minuterie.current = setTimeout(() => {
      localisation
        .lieux(q)
        .then(lieux => {
          if (numero !== derniere.current) return;
          // Une même ville peut revenir sous plusieurs types : clé composée
          setOptions(
            lieux.map(l => ({
              id: `${l.type}-${l.id}`,
              libelle: l.nom,
              detail: [TYPE_LIEU[l.type] ?? l.type, l.region].filter(Boolean).join(' · '),
            }))
          );
        })
        .catch(() => {
          // Suggestions indisponibles : la saisie libre suffit
          if (numero === derniere.current) setOptions([]);
        });
    }, ANTI_REBOND_MS);
  };

  return (
    <Combobox
      id={id}
      value={value}
      onChange={texte => {
        onChange(texte);
        chercher(texte);
      }}
      options={options}
      onSelect={o => {
        clearTimeout(minuterie.current);
        derniere.current += 1;
        onChange(o.libelle);
        setOptions([]);
      }}
      annonce={n => (n > 1 ? `${n} lieux suggérés, flèches haut et bas pour les parcourir.` : '1 lieu suggéré, flèche bas pour le choisir.')}
      hasError={hasError}
      describedBy={describedBy}
      placeholder={placeholder}
      autoComplete="off"
      className={inputClass(hasError)}
    />
  );
}
