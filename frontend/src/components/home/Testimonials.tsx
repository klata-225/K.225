import React from 'react';
import { Star, Quote } from 'lucide-react';
import { Testimonial } from '../../types';
import SectionHeader from '../ui/SectionHeader';
import Reveal from '../ui/Reveal';

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');

export default function Testimonials({ testimonials }: { testimonials: Testimonial[] }) {
  if (testimonials.length === 0) return null;

  return (
    <section className="py-20 sm:py-24 bg-slate-50" id="testimonials-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader
            eyebrow="Témoignages"
            title="Ils ont retrouvé leurs papiers"
            description="Des propriétaires et des inventeurs racontent leur restitution avec KLATA."
          />
        </Reveal>

        <ul className="mt-12 -mx-4 px-4 flex lg:justify-center gap-5 overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar pb-2">
          {testimonials.map(testi => {
            const isInventor = testi.role === 'INVENTEUR';
            return (
              <li
                key={testi.id}
                className="snap-start shrink-0 w-[85%] xs:w-[22rem] lg:w-[24rem] flex flex-col justify-between gap-6 p-6 bg-white rounded-3xl border border-slate-200"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-0.5" aria-label={`${testi.rating} étoiles sur 5`}>
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i < testi.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200 fill-slate-200'}`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <Quote className="w-6 h-6 text-indigo-100" aria-hidden="true" />
                  </div>
                  <blockquote className="text-slate-700 leading-relaxed">« {testi.content} »</blockquote>
                </div>

                <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${
                      isInventor ? 'bg-emerald-50 text-emerald-800' : 'bg-accent-50 text-accent-800'
                    }`}
                    aria-hidden="true"
                  >
                    {initials(testi.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{testi.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {isInventor ? 'Inventeur' : 'Propriétaire'} · {testi.documentName}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
