import React, { useState } from 'react';
import { Star, Check } from 'lucide-react';
import { Demande } from '../types';

interface TestimonialFormProps {
  demande: Demande;
  role: 'INVENTEUR' | 'PROPRIÉTAIRE';
  onAddTestimonial: (testimonial: {
    name: string;
    role: 'PROPRIÉTAIRE' | 'INVENTEUR';
    documentName: string;
    content: string;
    rating: number;
    avatarUrl?: string;
  }) => void;
  setDemandes: React.Dispatch<React.SetStateAction<Demande[]>>;
  fullName: string;
}

export default function TestimonialForm({
  demande,
  role,
  onAddTestimonial,
  setDemandes,
  fullName
}: TestimonialFormProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    // Submit testimonial to global list
    onAddTestimonial({
      name: fullName,
      role: role === 'PROPRIÉTAIRE' ? 'PROPRIÉTAIRE' : 'INVENTEUR',
      documentName: demande.docName,
      content: text.trim(),
      rating: rating,
      avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(fullName)}`
    });

    // Mark as reviewed in demands list
    setDemandes((prev) =>
      prev.map((d) => {
        if (d.id === demande.id) {
          return role === 'INVENTEUR'
            ? {
                ...d,
                isReviewedByInventeur: true,
                inventeurTestimonial: text.trim(),
                inventeurRating: rating
              }
            : {
                ...d,
                isReviewedByLoser: true,
                loserTestimonial: text.trim(),
                loserRating: rating
              };
        }
        return d;
      })
    );
  };

  const handleSkip = () => {
    setDemandes((prev) =>
      prev.map((d) => {
        if (d.id === demande.id) {
          return role === 'INVENTEUR'
            ? { ...d, isReviewedByInventeur: true }
            : { ...d, isReviewedByLoser: true };
        }
        return d;
      })
    );
  };

  if (!isFormOpen) {
    return (
      <div className="flex gap-2 pt-1" id={`testimonial-options-${demande.id}`}>
        <button
          type="button"
          onClick={() => setIsFormOpen(true)}
          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[10px] uppercase tracking-wider rounded-xl transition-all cursor-pointer shadow-sm shadow-indigo-200"
          id={`btn-open-review-${demande.id}`}
        >
          Oui, témoigner
        </button>
        <button
          type="button"
          onClick={handleSkip}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black text-[10px] uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          id={`btn-skip-review-${demande.id}`}
        >
          Plus tard / Ignorer
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-1.5" id={`testimonial-form-${demande.id}`}>
      <div className="space-y-1">
        <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Note globale</label>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setRating(val)}
              className="focus:outline-none transition-transform active:scale-90"
              id={`star-btn-${demande.id}-${val}`}
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  val <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Votre message</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ex: J'ai récupéré mon permis de conduire en toute sécurité. Un service d'utilité publique formidable !"
          rows={3}
          className="w-full text-xs font-semibold p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-800 placeholder:text-slate-400 leading-relaxed"
          required
          id={`textarea-review-${demande.id}`}
        />
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm shadow-emerald-200"
          id={`btn-submit-review-${demande.id}`}
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" /> Envoyer mon témoignage
        </button>
        <button
          type="button"
          onClick={() => setIsFormOpen(false)}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black text-[10px] uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          id={`btn-cancel-review-${demande.id}`}
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
