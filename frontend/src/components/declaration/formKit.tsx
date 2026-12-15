import React from 'react';
import { Check, Camera, RefreshCw } from 'lucide-react';
import { DocCarteGrise, DocCarteBancaire, DocAttestation, DocCni, DocPassport, DocPermis, FileText } from '../ui/icones';
import { DOCUMENT_CONFIGS } from '../../data';

export type Tone = 'accent' | 'success';

export const inputClass = (hasError?: boolean) =>
  `w-full min-h-12 px-4 bg-white border rounded-xl text-base text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:ring-4 ${
    hasError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-100'
  }`;

interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

export function Field({ id, label, required, hint, error, className = '', children }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800 mb-1.5">
        {label}
        {required ? <span className="text-rose-600"> *</span> : <span className="text-slate-500 font-normal"> (facultatif)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

/** Clés : noms d'icônes de `data.ts` (cni, passeport, permis, carte bancaire, attestation, carte grise). */
const DOC_ICONS: Record<string, React.ElementType> = {
  IdCard: DocCni,
  FileText: DocPassport,
  Award: DocPermis,
  CreditCard: DocCarteBancaire,
  FileUser: DocAttestation,
  CarFront: DocCarteGrise,
};
export const SHORT_DOC_NAMES: Record<string, string> = {
  cni: "Carte d'identité",
  passport: 'Passeport',
  license: 'Permis de conduire',
  'bank-card': 'Carte bancaire',
  attestation: "Attestation d'identité",
  'carte-grise': 'Carte grise',
};

export const docIcon = (docId: string) => DOC_ICONS[DOCUMENT_CONFIGS.find(d => d.id === docId)?.icon ?? ''] ?? FileText;

interface DocTypeGridProps {
  selected: string[];
  multiple: boolean;
  tone: Tone;
  onToggle: (docId: string) => void;
}

/** Tuiles de choix du type de document (cases à cocher ou boutons radio). */
export function DocTypeGrid({ selected, multiple, tone, onToggle }: DocTypeGridProps) {
  const activeTile = tone === 'accent' ? 'border-accent-600 bg-accent-50 ring-accent-600' : 'border-emerald-600 bg-emerald-50 ring-emerald-600';
  const activeIcon = tone === 'accent' ? 'bg-accent-700 text-white' : 'bg-emerald-700 text-white';

  return (
    <div className="grid grid-cols-2 gap-3" role={multiple ? 'group' : 'radiogroup'} aria-label="Type de document">
      {DOCUMENT_CONFIGS.map(doc => {
        const isSelected = selected.includes(doc.id);
        const Icon = docIcon(doc.id);
        return (
          <button
            key={doc.id}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={isSelected}
            onClick={() => onToggle(doc.id)}
            className={`relative flex flex-col items-start gap-3 p-4 min-h-28 rounded-2xl border text-left cursor-pointer transition-all ${
              isSelected ? `${activeTile} ring-1` : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${isSelected ? activeIcon : 'bg-slate-100 text-slate-600'}`}>
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="font-semibold text-slate-900 leading-snug">{SHORT_DOC_NAMES[doc.id] ?? doc.name}</span>
            <span
              className={`absolute top-3 right-3 w-5 h-5 flex items-center justify-center border transition-all ${multiple ? 'rounded-md' : 'rounded-full'} ${
                isSelected ? (tone === 'accent' ? 'bg-accent-700 border-accent-700 text-white' : 'bg-emerald-700 border-emerald-700 text-white') : 'bg-white border-slate-300'
              }`}
              aria-hidden="true"
            >
              {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const readRaw = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

/** Côté le plus long d'une photo envoyée : assez pour lire une pièce, bien moins lourd qu'une photo brute */
const MAX_SIDE = 1600;

/**
 * Lit une photo et la réduit avant l'envoi (JPEG, 1600 px au plus) : une photo
 * de téléphone de 4 Mo passe à environ 300 Ko, ce qui compte sur un forfait mobile.
 * En cas d'échec (format non lisible par le navigateur), la photo est gardée telle quelle.
 */
export const readFileAsDataUrl = async (file: File): Promise<string> => {
  const raw = await readRaw(file);
  if (!file.type.startsWith('image/')) return raw;
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = raw;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    if (scale === 1 && file.size < 500_000) return raw;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) return raw;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', 0.8);
    return compressed.length < raw.length ? compressed : raw;
  } catch {
    return raw;
  }
};

interface PhotoSlotProps {
  id: string;
  label: string;
  preview?: string | null;
  error?: string;
  compact?: boolean;
  onChange: (dataUrl: string) => void;
}

/** Zone de photo : ouvre l'appareil photo sur mobile, affiche l'aperçu une fois chargée. */
export function PhotoSlot({ id, label, preview, error, compact, onChange }: PhotoSlotProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className={`relative flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed cursor-pointer overflow-hidden transition-colors ${
          compact ? 'h-28' : 'h-40 sm:h-48'
        } ${
          preview
            ? 'border-emerald-300 bg-emerald-50/40'
            : error
              ? 'border-rose-300 bg-rose-50/40'
              : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/40'
        }`}
      >
        <input
          id={id}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={async e => {
            const file = e.target.files?.[0];
            if (file) onChange(await readFileAsDataUrl(file));
          }}
        />
        {preview ? (
          <>
            <img src={preview} alt={label} className="absolute inset-0 w-full h-full object-cover" />
            <span className="absolute bottom-2 left-2 right-2 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-900/75 text-white text-xs font-medium">
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> {label} · Changer
            </span>
          </>
        ) : (
          <>
            <span className="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-600 flex items-center justify-center">
              <Camera className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-medium text-slate-800">{label}</span>
          </>
        )}
      </label>
      {error && (
        <p className="mt-1.5 text-sm text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
