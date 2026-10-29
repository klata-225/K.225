import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, EyeOff, ImageOff, Maximize2 } from 'lucide-react';
import PhotoSignee from '../ui/PhotoSignee';

export interface CarouselPhoto {
  url?: string;
  /** Ce que montre la photo : « CNI · Recto » */
  label: string;
}

interface PhotoCarouselProps {
  photos: CarouselPhoto[];
  /** Avant paiement, la zone du numéro reste floutée */
  masked?: boolean;
  /** Agrandit la photo affichée (son rang dans `photos`) */
  onZoom?: (index: number) => void;
  /** Recharge les données du dossier quand un lien de photo a expiré */
  onRenouveler?: () => Promise<unknown>;
}

/**
 * Les pièces d'un même dossier, recto et verso, l'une après l'autre.
 * Flèches, points, et glissement du doigt sur téléphone.
 */
export default function PhotoCarousel({ photos, masked, onZoom, onRenouveler }: PhotoCarouselProps) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef<number | null>(null);
  /** Faux quand la photo en cours laisse place à « Photo indisponible » */
  const [photoAffichee, setPhotoAffichee] = useState(true);

  if (photos.length === 0) return null;

  const total = photos.length;
  const rang = Math.min(index, total - 1);
  const current = photos[rang];
  const go = (next: number) => setIndex((next + total) % total);

  return (
    <div className="space-y-2" id="photo-carousel">
      <div
        className="relative overflow-hidden rounded-2xl bg-slate-100"
        onTouchStart={e => {
          touchStart.current = e.touches[0].clientX;
        }}
        onTouchEnd={e => {
          if (touchStart.current === null) return;
          const delta = e.changedTouches[0].clientX - touchStart.current;
          if (Math.abs(delta) > 40) go(delta < 0 ? index + 1 : index - 1);
          touchStart.current = null;
        }}
      >
        {current.url ? (
          <PhotoSignee
            src={current.url}
            alt={current.label}
            className="w-full h-52 sm:h-60 object-cover"
            fallbackClassName="w-full h-52 sm:h-60 pt-10"
            onRenouveler={onRenouveler}
            onAfficheeChange={setPhotoAffichee}
          />
        ) : (
          <span className="flex w-full h-52 sm:h-60 items-center justify-center text-slate-400">
            <ImageOff className="w-8 h-8" aria-hidden="true" />
          </span>
        )}

        {/* Ce que montre la vue en cours */}
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/70 text-white text-xs font-medium">
          {current.label}
        </span>

        {total > 1 && (
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-slate-900/70 text-white text-xs font-mono">
            {index + 1}/{total}
          </span>
        )}

        {current.url && photoAffichee && onZoom && !masked && (
          <button
            type="button"
            onClick={() => onZoom(rang)}
            className="absolute bottom-3 right-3 w-10 h-10 rounded-xl bg-slate-900/70 text-white flex items-center justify-center cursor-pointer"
            aria-label="Agrandir la photo"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {masked && (!current.url || photoAffichee) && (
          <div className="absolute inset-x-0 bottom-0 h-16 bg-white/40 backdrop-blur-md flex items-center justify-center gap-2 text-sm font-medium text-slate-800">
            <EyeOff className="w-4 h-4" aria-hidden="true" />
            Numéro masqué jusqu'au paiement
          </div>
        )}

        {total > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-800 flex items-center justify-center shadow cursor-pointer"
              aria-label="Photo précédente"
              id="carousel-prev"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-800 flex items-center justify-center shadow cursor-pointer"
              aria-label="Photo suivante"
              id="carousel-next"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Photos de la pièce">
          {photos.map((photo, i) => (
            <button
              key={`${photo.label}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={photo.label}
              onClick={() => setIndex(i)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                i === index ? 'w-6 bg-slate-800' : 'w-2 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
